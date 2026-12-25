import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { availableDeliveriesResponseSchema, courierDeliveryResponseSchema } from "@delivery/shared";
import { and, eq } from "drizzle-orm";
import request from "supertest";
import { v7 as uuidv7 } from "uuid";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FakeAccessTokenVerifier } from "../../../../../test/fakes/fake-access-token-verifier.js";
import { marketplace, type TestAccount } from "../../../../../test/fixtures/marketplace.js";
import { createTestDb } from "../../../../../test/test-db.js";
import { AppModule } from "../../../../app.module.js";
import { loadEnv } from "../../../../platform/config/env.js";
import { ENV } from "../../../../platform/config/index.js";
import { DB, type Db } from "../../../../platform/db/index.js";
import { OutboxRelay } from "../../../../platform/outbox/index.js";
import { ACCESS_TOKEN_VERIFIER } from "../../../identity/domain/ports/access-token-verifier.js";
import { orderEvents } from "../../../orders/infrastructure/persistence/orders.schema.js";
import { deliveries } from "../persistence/dispatch.schema.js";

const env = loadEnv({
  DATABASE_URL: "postgresql://u:p@localhost:5432/postgres",
  SUPABASE_URL: "https://abc.supabase.co",
  SUPABASE_SECRET_KEY: "sb_secret_x",
  LOG_LEVEL: "silent",
});

describe("entregas disponibles y aceptar (primero que acepta)", () => {
  let app: INestApplication;
  let db: Db;
  let closeDb: () => Promise<void>;
  let relay: OutboxRelay;
  let market: Awaited<ReturnType<typeof marketplace>>;
  const tokens = new FakeAccessTokenVerifier();
  const http = () => request(app.getHttpServer());

  async function courierOnDuty(): Promise<TestAccount> {
    const courier = await market.account("courier");
    await http().put("/v1/courier/me/availability").set(courier.auth).send({ online: true }).expect(200);
    return courier;
  }
  /** Pedido aceptado por el comercio, con su entrega abierta. */
  async function openDelivery() {
    const { orderId, totalCents } = await market.placeOrder();
    await market.merchantAction(orderId, "accept", { prepMinutes: 20 });
    await relay.drainOnce();
    const [row] = await db.select().from(deliveries).where(eq(deliveries.orderId, orderId));
    return { orderId, totalCents, deliveryId: row!.id };
  }
  const available = (c: TestAccount) => http().get("/v1/courier/deliveries/available").set(c.auth);
  const accept = (c: TestAccount, deliveryId: string, key = uuidv7()) =>
    http().post(`/v1/courier/deliveries/${deliveryId}/accept`).set(c.auth).set("Idempotency-Key", key);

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

  it("fuera de turno no ve entregas (409 COURIER_OFFLINE); un cliente recibe 403", async () => {
    const offDuty = await market.account("courier");
    expect((await available(offDuty).expect(409)).body.code).toBe("COURIER_OFFLINE");
    await available(market.customer).expect(403);
  });

  it("en turno ve la entrega abierta sin la dirección exacta; al aceptarla recibe la dirección completa", async () => {
    const { orderId, deliveryId, totalCents } = await openDelivery();
    const ana = await courierOnDuty();
    const listed = availableDeliveriesResponseSchema.parse((await available(ana).expect(200)).body).deliveries.find((d) => d.id === deliveryId);
    expect(listed).toMatchObject({ merchantName: "Asadero El Cerro", dropoffNeighborhood: "Central", cashToCollect: { cents: totalCents } });
    // Comida $5,00 con 10 % de comisión: el repartidor paga $4,50 al local.
    expect(listed!.merchantPayout).toEqual({ cents: 450, currency: "USD" });
    expect(listed!.distanceMeters).toBeGreaterThan(0);
    expect(JSON.stringify(listed)).not.toContain(market.dropoff.reference);

    const res = courierDeliveryResponseSchema.parse((await accept(ana, deliveryId).expect(200)).body);
    expect(res.delivery).toMatchObject({ id: deliveryId, orderId, status: "ASSIGNED", dropoff: { reference: market.dropoff.reference } });
    expect(res.delivery!.merchantPayout).toEqual({ cents: 450, currency: "USD" });
    expect((await http().get("/v1/courier/me/delivery").set(ana.auth).expect(200)).body.delivery.id).toBe(deliveryId);

    // El pedido queda anotado en su línea de tiempo (D3: dispatch avisa a orders por su fachada).
    const noted = await db.select().from(orderEvents).where(and(eq(orderEvents.orderId, orderId), eq(orderEvents.type, "dispatch.courier_assigned")));
    expect(noted).toHaveLength(1);
    expect(noted[0]!.payload).toEqual({ courierId: ana.id });
  });

  it("dos repartidores aceptan a la vez: uno gana y el otro recibe ALREADY_ASSIGNED", async () => {
    const { deliveryId } = await openDelivery();
    const [ana, luis] = [await courierOnDuty(), await courierOnDuty()];
    const results = await Promise.all([accept(ana, deliveryId), accept(luis, deliveryId)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(results.find((r) => r.status === 409)!.body.code).toBe("ALREADY_ASSIGNED");
  });

  it("el reintento con la misma clave responde igual; con una entrega en curso no ve ni toma otras", async () => {
    const first = await openDelivery();
    const second = await openDelivery();
    const ana = await courierOnDuty();
    const key = uuidv7();
    const once = await accept(ana, first.deliveryId, key).expect(200);
    const again = await accept(ana, first.deliveryId, key).expect(200);
    expect(again.body).toEqual(once.body);

    expect(availableDeliveriesResponseSchema.parse((await available(ana).expect(200)).body).deliveries).toEqual([]);
    expect((await accept(ana, second.deliveryId).expect(409)).body.code).toBe("HAS_ACTIVE_DELIVERY");
  });

  it("una entrega cancelada ya no se puede aceptar; una inexistente responde 404", async () => {
    const { orderId, deliveryId } = await openDelivery();
    await market.merchantAction(orderId, "cancel", { reasonCode: "OUT_OF_STOCK" });
    await relay.drainOnce();
    const ana = await courierOnDuty();
    expect((await accept(ana, deliveryId).expect(409)).body.code).toBe("DELIVERY_TRANSITION_NOT_ALLOWED");
    expect((await accept(ana, uuidv7()).expect(404)).body.code).toBe("DELIVERY_NOT_FOUND");
    await http().post(`/v1/courier/deliveries/${deliveryId}/accept`).set(ana.auth).expect(400); // sin Idempotency-Key
  });
});
