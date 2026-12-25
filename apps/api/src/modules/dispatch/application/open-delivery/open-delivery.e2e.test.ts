import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FakeAccessTokenVerifier } from "../../../../../test/fakes/fake-access-token-verifier.js";
import { marketplace, zumba } from "../../../../../test/fixtures/marketplace.js";
import { createTestDb } from "../../../../../test/test-db.js";
import { AppModule } from "../../../../app.module.js";
import { loadEnv } from "../../../../platform/config/env.js";
import { ENV } from "../../../../platform/config/index.js";
import { DB, type Db } from "../../../../platform/db/index.js";
import { OutboxRelay } from "../../../../platform/outbox/index.js";
import { outboxEvents } from "../../../../platform/outbox/outbox.schema.js";
import { ACCESS_TOKEN_VERIFIER } from "../../../identity/domain/ports/access-token-verifier.js";
import { deliveries, deliveryEvents } from "../../infrastructure/persistence/dispatch.schema.js";

const env = loadEnv({
  DATABASE_URL: "postgresql://u:p@localhost:5432/postgres",
  SUPABASE_URL: "https://abc.supabase.co",
  SUPABASE_SECRET_KEY: "sb_secret_x",
  LOG_LEVEL: "silent",
});

describe("orders.accepted / orders.cancelled → entrega", () => {
  let app: INestApplication;
  let db: Db;
  let closeDb: () => Promise<void>;
  let relay: OutboxRelay;
  let market: Awaited<ReturnType<typeof marketplace>>;
  const tokens = new FakeAccessTokenVerifier();
  const deliveryOf = async (orderId: string) => (await db.select().from(deliveries).where(eq(deliveries.orderId, orderId)))[0];

  beforeAll(async () => {
    ({ db, close: closeDb } = await createTestDb());
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ENV)
      .useValue(env)
      .overrideProvider(DB)
      .useValue(db)
      .overrideProvider(ACCESS_TOKEN_VERIFIER)
      .useValue(tokens)
      .compile();
    app = moduleRef.createNestApplication({ logger: false });
    app.setGlobalPrefix("v1");
    await app.init();
    relay = app.get(OutboxRelay);
    market = await marketplace(app, db, tokens);
  });
  afterAll(async () => {
    await app.close();
    await closeDb();
  });

  it("al aceptar el comercio, se abre la entrega con el local, la dirección y el total a cobrar", async () => {
    const { orderId, totalCents } = await market.placeOrder();
    await relay.drainOnce();
    expect(await deliveryOf(orderId)).toBeUndefined(); // todavía no: el comercio no aceptó

    expect((await market.merchantAction(orderId, "accept", { prepMinutes: 20 })).status).toBe(200);
    await relay.drainOnce();

    const delivery = await deliveryOf(orderId);
    expect(delivery).toMatchObject({
      status: "OPEN",
      courierId: null,
      customerId: market.customer.id,
      merchantName: "Asadero El Cerro",
      dropoffReference: market.dropoff.reference,
      dropoffNeighborhood: "Central",
      cashToCollectCents: totalCents,
      version: 1,
    });
    expect({ lat: delivery!.pickupPoint.lat, lng: delivery!.pickupPoint.lng }).toEqual(zumba);
    expect({ lat: delivery!.dropoffPoint.lat, lng: delivery!.dropoffPoint.lng }).toEqual(market.dropoff.location);
  });

  it("si el evento se entrega dos veces, sigue habiendo una sola entrega", async () => {
    const { orderId } = await market.placeOrder();
    await market.merchantAction(orderId, "accept", { prepMinutes: 20 });
    await relay.drainOnce();
    const { id } = (await deliveryOf(orderId))!;
    // Simula la reentrega saltando el inbox: el caso de uso también es idempotente.
    await db.execute(`delete from platform.processed_events where consumer = 'dispatch.open_delivery'`);
    await db.execute(`update platform.outbox_events set published_at = null where aggregate_id = '${orderId}'`);
    await relay.drainOnce();
    expect((await db.select().from(deliveries).where(eq(deliveries.orderId, orderId))).map((d) => d.id)).toEqual([id]);
  });

  it("si el comercio cancela después de aceptar, la entrega se cancela", async () => {
    const { orderId } = await market.placeOrder();
    await market.merchantAction(orderId, "accept", { prepMinutes: 20 });
    await relay.drainOnce();
    expect((await market.merchantAction(orderId, "cancel", { reasonCode: "OUT_OF_STOCK" })).status).toBe(200);
    await relay.drainOnce();

    const delivery = (await deliveryOf(orderId))!;
    expect(delivery).toMatchObject({ status: "CANCELLED", version: 2 });
    const timeline = await db.select().from(deliveryEvents).where(eq(deliveryEvents.deliveryId, delivery.id));
    expect(timeline.map((e) => [e.toStatus, e.reasonCode])).toEqual([
      ["OPEN", null],
      ["CANCELLED", "ORDER_CANCELLED"],
    ]);
  });

  it("un pedido cancelado antes de aceptarse nunca abre entrega", async () => {
    const { orderId } = await market.placeOrder();
    await market.merchantAction(orderId, "reject", { reasonCode: "OUT_OF_STOCK" });
    await relay.drainOnce();
    expect(await deliveryOf(orderId)).toBeUndefined();
  });

  it("si la cancelación se procesa antes que la aceptación, no queda una entrega abierta", async () => {
    const { orderId } = await market.placeOrder();
    await market.merchantAction(orderId, "accept", { prepMinutes: 20 });
    // Como tras un fallo pasajero: el relay reprograma la aceptación y sigue con los demás eventos.
    const accepted = and(eq(outboxEvents.aggregateId, orderId), eq(outboxEvents.type, "orders.accepted"));
    await db.update(outboxEvents).set({ availableAt: new Date(Date.now() + 60_000) }).where(accepted);
    await market.merchantAction(orderId, "cancel", { reasonCode: "OUT_OF_STOCK" });
    await relay.drainOnce();
    await db.update(outboxEvents).set({ availableAt: new Date(0) }).where(accepted);
    await relay.drainOnce();

    expect(await deliveryOf(orderId)).toBeUndefined();
    const [event] = await db.select().from(outboxEvents).where(accepted);
    expect(event?.publishedAt).not.toBeNull(); // terminado, no reintentándose
  });
});
