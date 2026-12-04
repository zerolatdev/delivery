import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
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
import { orderEvents, orders } from "../../../orders/infrastructure/persistence/orders.schema.js";
import { deliveries } from "../persistence/dispatch.schema.js";

const env = loadEnv({
  DATABASE_URL: "postgresql://u:p@localhost:5432/postgres",
  SUPABASE_URL: "https://abc.supabase.co",
  SUPABASE_SECRET_KEY: "sb_secret_x",
  LOG_LEVEL: "silent",
});

describe("acciones del repartidor: retiro, entrega, fallo y liberar", () => {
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
  const act = (c: TestAccount, deliveryId: string, action: string, body: object = {}, key = uuidv7()) =>
    http().post(`/v1/courier/deliveries/${deliveryId}/${action}`).set(c.auth).set("Idempotency-Key", key).send(body);

  /** Pedido aceptado, entrega abierta y tomada por un repartidor en turno. */
  async function assigned() {
    const { orderId, totalCents } = await market.placeOrder();
    await market.merchantAction(orderId, "accept", { prepMinutes: 20 });
    await relay.drainOnce();
    const [row] = await db.select().from(deliveries).where(eq(deliveries.orderId, orderId));
    const courier = await courierOnDuty();
    await act(courier, row!.id, "accept").expect(200);
    return { orderId, totalCents, deliveryId: row!.id, courier };
  }
  const statusOf = async (orderId: string, deliveryId: string) => ({
    order: (await db.select({ s: orders.status }).from(orders).where(eq(orders.id, orderId)))[0]?.s,
    delivery: (await db.select({ s: deliveries.status }).from(deliveries).where(eq(deliveries.id, deliveryId)))[0]?.s,
  });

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

  it("ciclo completo; retirar antes de que esté listo o cobrar otro monto no cambia nada", async () => {
    const { orderId, totalCents, deliveryId, courier } = await assigned();

    // El comercio aún no marcó listo: orders lo rechaza y la entrega tampoco avanza (misma transacción).
    expect((await act(courier, deliveryId, "pickup").expect(409)).body.code).toBe("ORDER_TRANSITION_NOT_ALLOWED");
    expect(await statusOf(orderId, deliveryId)).toEqual({ order: "ACCEPTED", delivery: "ASSIGNED" });

    await market.merchantAction(orderId, "ready");
    const picked = await act(courier, deliveryId, "pickup").expect(200);
    expect(picked.body.delivery).toMatchObject({ id: deliveryId, status: "PICKED_UP" });
    expect(await statusOf(orderId, deliveryId)).toEqual({ order: "PICKED_UP", delivery: "PICKED_UP" });

    const wrongCash = { cashCollected: { cents: totalCents - 100, currency: "USD" } };
    expect((await act(courier, deliveryId, "deliver", wrongCash).expect(422)).body.code).toBe("CASH_AMOUNT_MISMATCH");
    expect(await statusOf(orderId, deliveryId)).toEqual({ order: "PICKED_UP", delivery: "PICKED_UP" });

    const key = uuidv7();
    const done = await act(courier, deliveryId, "deliver", { cashCollected: { cents: totalCents, currency: "USD" } }, key).expect(200);
    expect(done.body).toEqual({ delivery: null });
    expect(await statusOf(orderId, deliveryId)).toEqual({ order: "DELIVERED", delivery: "DELIVERED" });
    // Reintento tras un corte de señal: misma respuesta, sin efectos.
    expect((await act(courier, deliveryId, "deliver", { cashCollected: { cents: totalCents, currency: "USD" } }, key).expect(200)).body).toEqual({ delivery: null });
    // Ya puede salir de turno.
    await http().put("/v1/courier/me/availability").set(courier.auth).send({ online: false }).expect(200);
  });

  it("no pudo entregar: el pedido queda en DELIVERY_FAILED con el motivo", async () => {
    const { orderId, deliveryId, courier } = await assigned();
    await market.merchantAction(orderId, "ready");
    await act(courier, deliveryId, "pickup").expect(200);
    await act(courier, deliveryId, "failure", { reasonCode: "NO_ANSWER", note: "No contesta el teléfono" }).expect(200);
    expect(await statusOf(orderId, deliveryId)).toEqual({ order: "DELIVERY_FAILED", delivery: "FAILED" });
  });

  it("liberar antes del retiro: la entrega vuelve a estar abierta y otro repartidor la toma", async () => {
    const { orderId, deliveryId, courier } = await assigned();
    expect((await act(courier, deliveryId, "release", { reasonCode: "VEHICLE_PROBLEM" }).expect(200)).body).toEqual({ delivery: null });
    expect(await statusOf(orderId, deliveryId)).toEqual({ order: "ACCEPTED", delivery: "OPEN" });
    const noted = await db.select().from(orderEvents).where(and(eq(orderEvents.orderId, orderId), eq(orderEvents.type, "dispatch.courier_unassigned")));
    expect(noted).toHaveLength(1);

    const luis = await courierOnDuty();
    await act(luis, deliveryId, "accept").expect(200);
    expect((await db.select().from(deliveries).where(eq(deliveries.id, deliveryId)))[0]?.courierId).toBe(luis.id);
  });

  it("otro repartidor no puede actuar sobre la entrega (404); sin Idempotency-Key 400", async () => {
    const { deliveryId } = await assigned();
    const intruso = await courierOnDuty();
    expect((await act(intruso, deliveryId, "release", { reasonCode: "OTHER" }).expect(404)).body.code).toBe("DELIVERY_NOT_FOUND");
    await http().post(`/v1/courier/deliveries/${deliveryId}/pickup`).set(intruso.auth).expect(400);
  });
});
