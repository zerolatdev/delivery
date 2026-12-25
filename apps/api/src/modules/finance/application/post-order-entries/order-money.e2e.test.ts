import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { eq, isNull, sql } from "drizzle-orm";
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
import { outboxEvents } from "../../../../platform/outbox/outbox.schema.js";
import { deliveries } from "../../../dispatch/infrastructure/persistence/dispatch.schema.js";
import { ACCESS_TOKEN_VERIFIER } from "../../../identity/domain/ports/access-token-verifier.js";
import { journalEntries } from "../../infrastructure/persistence/finance.schema.js";
import { JOURNAL_REPOSITORY, type JournalRepository } from "../../domain/ports/journal.repository.js";

const env = loadEnv({
  DATABASE_URL: "postgresql://u:p@localhost:5432/postgres",
  SUPABASE_URL: "https://abc.supabase.co",
  SUPABASE_SECRET_KEY: "sb_secret_x",
  LOG_LEVEL: "silent",
});

describe("pedido en efectivo → asientos", () => {
  let app: INestApplication;
  let db: Db;
  let closeDb: () => Promise<void>;
  let relay: OutboxRelay;
  let journal: JournalRepository;
  let market: Awaited<ReturnType<typeof marketplace>>;
  const tokens = new FakeAccessTokenVerifier();
  const act = (c: TestAccount, deliveryId: string, action: string, body: object = {}) =>
    request(app.getHttpServer()).post(`/v1/courier/deliveries/${deliveryId}/${action}`).set(c.auth).set("Idempotency-Key", uuidv7()).send(body);
  const balance = async (c: TestAccount) => {
    const { side, amount } = await journal.courierBalance(c.id);
    return [side, amount.cents];
  };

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
    journal = app.get(JOURNAL_REPOSITORY, { strict: false });
    market = await marketplace(app, db, tokens);
  });
  afterAll(async () => {
    await app.close();
    await closeDb();
  });

  const resolve = (as: TestAccount, orderId: string, body: object) =>
    request(app.getHttpServer()).post(`/v1/admin/orders/${orderId}/resolve-failure`).set(as.auth).send(body);
  const pendingEvents = async () =>
    (await db.select({ id: outboxEvents.id }).from(outboxEvents).where(isNull(outboxEvents.publishedAt))).length;

  /** Pedido recogido por un repartidor nuevo, que ya pagó al local. */
  async function pickedUp() {
    const { orderId, totalCents } = await market.placeOrder();
    await market.merchantAction(orderId, "accept", { prepMinutes: 20 });
    await relay.drainOnce();
    const [delivery] = await db.select().from(deliveries).where(eq(deliveries.orderId, orderId));
    const courier = await market.account("courier");
    await request(app.getHttpServer()).put("/v1/courier/me/availability").set(courier.auth).send({ online: true }).expect(200);
    await act(courier, delivery!.id, "accept").expect(200);
    await act(courier, delivery!.id, "pickup").expect(200);
    await relay.drainOnce();
    return { orderId, totalCents, deliveryId: delivery!.id, courier };
  }

  // Comida $5,00, envío $1,50 y 10 % de comisión: paga $4,50 al local y termina debiendo $0,50.
  it("retiro y entrega dejan al repartidor debiendo solo la comisión, también si el evento se repite", async () => {
    const { orderId, totalCents, deliveryId, courier } = await pickedUp();
    expect(await balance(courier)).toEqual(["in_favor", 450]);

    await act(courier, deliveryId, "deliver", { cashCollected: { cents: totalCents, currency: "USD" } }).expect(200);
    await relay.drainOnce();
    expect(await balance(courier)).toEqual(["owes", 50]);

    // Reentrega saltando el inbox: la clave del asiento evita duplicar dinero.
    await db.execute(sql`delete from platform.processed_events where consumer = 'finance.post_order_entries'`);
    await db.execute(sql`update platform.outbox_events set published_at = null where aggregate_id = ${orderId}`);
    await relay.drainOnce();
    expect(await balance(courier)).toEqual(["owes", 50]);
  });

  it.each([
    ["se entregó al final: debe la comisión", { resolution: "DELIVERED" }, ["owes", 50]],
    ["el comercio devolvió el dinero: al día", { resolution: "CANCELLED", foodCostPaidBy: "merchant" }, ["settled", 0]],
    ["asume la plataforma: conserva lo que pagó", { resolution: "CANCELLED", foodCostPaidBy: "platform" }, ["in_favor", 450]],
  ])("entrega fallida, %s", async (_name, resolution, expected) => {
    const admin = await market.account("admin");
    const { orderId, deliveryId, courier } = await pickedUp();
    await act(courier, deliveryId, "failure", { reasonCode: "NO_ANSWER" }).expect(200);
    await relay.drainOnce();
    expect(await balance(courier)).toEqual(["in_favor", 450]); // hasta que se resuelva

    const res = await resolve(admin, orderId, { ...resolution, note: "Revisado por teléfono" }).expect(200);
    expect(res.body.order.status).toBe(resolution.resolution);
    // La nota es interna: solo la ve administración.
    expect(JSON.stringify(res.body)).toContain("Revisado por teléfono");
    for (const [path, viewer] of [["orders", market.customer], ["merchant/orders", market.merchant]] as const) {
      const seen = await request(app.getHttpServer()).get(`/v1/${path}/${orderId}`).set(viewer.auth).expect(200);
      expect(seen.body.order.timeline.at(-1)).toMatchObject({ type: "admin.resolve_failure", note: null });
    }
    await relay.drainOnce();
    expect(await balance(courier)).toEqual(expected);
    // Ningún suscriptor (despacho incluido) rechazó el evento.
    expect(await pendingEvents()).toBe(0);
  });

  it("resolver exige rol admin, nota y decir quién asume la comida", async () => {
    const admin = await market.account("admin");
    const { orderId, courier } = await pickedUp();
    await resolve(courier, orderId, { resolution: "DELIVERED", note: "x" }).expect(403);
    await resolve(admin, orderId, { resolution: "DELIVERED" }).expect(400);
    await resolve(admin, orderId, { resolution: "CANCELLED", note: "x" }).expect(400);
    // Aún no ha fallado: no hay nada que resolver.
    expect((await resolve(admin, orderId, { resolution: "DELIVERED", note: "x" }).expect(409)).body.code).toBe("ORDER_TRANSITION_NOT_ALLOWED");
  });

  it("cancelar antes del retiro no mueve dinero", async () => {
    const { orderId } = await market.placeOrder();
    await market.merchantAction(orderId, "accept", { prepMinutes: 20 });
    await market.merchantAction(orderId, "cancel", { reasonCode: "OUT_OF_STOCK" });
    await relay.drainOnce();
    await relay.drainOnce(); // los avisos que publicó despacho en la primera vuelta
    expect(await db.select().from(journalEntries).where(eq(journalEntries.orderId, orderId))).toEqual([]);
    expect(await pendingEvents()).toBe(0);
  });

  it("el comercio dueño ve cuánto le paga el repartidor; antes de aceptar o si es ajeno, null", async () => {
    const payout = async (as: TestAccount, id: string) =>
      (await request(app.getHttpServer()).get(`/v1/merchant/orders/${id}/payout`).set(as.auth).expect(200)).body.payout;
    const usd = (cents: number) => ({ cents, currency: "USD" });
    const { orderId } = await market.placeOrder();
    expect(await payout(market.merchant, orderId)).toBeNull();

    await market.merchantAction(orderId, "accept", { prepMinutes: 20 });
    await relay.drainOnce();
    expect(await payout(market.merchant, orderId)).toEqual({ subtotal: usd(500), commission: usd(50), amount: usd(450) });
    expect(await payout(await market.account("merchant"), orderId)).toBeNull();
    expect(await payout(market.merchant, "no-es-un-id")).toBeNull();
    await request(app.getHttpServer()).get(`/v1/merchant/orders/${orderId}/payout`).set(market.customer.auth).expect(403);
  });

  it("administración encuentra la entrega fallida con su motivo y deja de verla al resolverla", async () => {
    const admin = await market.account("admin");
    const get = (as: TestAccount, path: string) => request(app.getHttpServer()).get(`/v1/admin/orders${path}`).set(as.auth);
    const failedIds = async () =>
      (await get(admin, "?status=DELIVERY_FAILED&limit=50").expect(200)).body.orders.map((o: { id: string }) => o.id);
    const { orderId, deliveryId, courier } = await pickedUp();
    await act(courier, deliveryId, "failure", { reasonCode: "NO_ANSWER" }).expect(200);

    expect(await failedIds()).toContain(orderId);
    const { order } = (await get(admin, `/${orderId}`).expect(200)).body;
    expect(order.timeline.at(-1)).toMatchObject({ toStatus: "DELIVERY_FAILED", reasonCode: "NO_ANSWER" });

    await resolve(admin, orderId, { resolution: "CANCELLED", foodCostPaidBy: "merchant", note: "Devolvió la comida" }).expect(200);
    expect(await failedIds()).not.toContain(orderId);
    await get(admin, "/no-es-un-id").expect(404);
    for (const as of [market.customer, market.merchant, courier]) {
      await get(as, "").expect(403);
      await get(as, `/${orderId}`).expect(403);
    }
  });
});
