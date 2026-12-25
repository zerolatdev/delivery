import type { INestApplication } from "@nestjs/common";
import { failedEventsResponseSchema } from "@delivery/shared";
import { Test } from "@nestjs/testing";
import { sql } from "drizzle-orm";
import request from "supertest";
import { v7 as uuidv7 } from "uuid";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FakeAccessTokenVerifier } from "../../../test/fakes/fake-access-token-verifier.js";
import { marketplace, type TestAccount } from "../../../test/fixtures/marketplace.js";
import { createTestDb } from "../../../test/test-db.js";
import { AppModule } from "../../app.module.js";
import { ACCESS_TOKEN_VERIFIER } from "../../modules/identity/domain/ports/access-token-verifier.js";
import { loadEnv } from "../config/env.js";
import { ENV } from "../config/index.js";
import { DB, type Db } from "../db/index.js";
import { OutboxRelay } from "./index.js";

const env = loadEnv({
  DATABASE_URL: "postgresql://u:p@localhost:5432/postgres",
  SUPABASE_URL: "https://abc.supabase.co",
  SUPABASE_SECRET_KEY: "sb_secret_x",
  LOG_LEVEL: "silent",
  OUTBOX_MAX_ATTEMPTS: "1",
});

describe("/v1/admin/events", () => {
  let app: INestApplication;
  let db: Db;
  let closeDb: () => Promise<void>;
  let relay: OutboxRelay;
  let admin: TestAccount;
  let market: Awaited<ReturnType<typeof marketplace>>;
  const tokens = new FakeAccessTokenVerifier();
  const get = (as: TestAccount) => request(app.getHttpServer()).get("/v1/admin/events/failed").set(as.auth);
  const post = (path: string, as: TestAccount = admin) => request(app.getHttpServer()).post(`/v1/admin/events/${path}`).set(as.auth);
  const list = async () => failedEventsResponseSchema.parse((await get(admin).expect(200)).body);
  const entries = async (orderId: string) =>
    (await db.execute<{ kind: string }>(sql`select kind from finance.journal_entries where order_id = ${orderId}`)).rows.map((r: { kind: string }) => r.kind);

  /** Retiro de un pedido sin condiciones: finance no puede asentarlo y el evento falla. */
  async function failedPickup() {
    const { orderId } = await market.placeOrder();
    const courier = await market.account("courier");
    const id = uuidv7();
    const payload = {
      orderId, storeId: market.storeId, customerId: market.customer.id, actorType: "courier",
      fromStatus: "READY_FOR_PICKUP", status: "PICKED_UP", reasonCode: null, courierId: courier.id, foodCostPaidBy: null,
    };
    await db.execute(sql`insert into platform.outbox_events (id, type, aggregate_type, aggregate_id, payload, occurred_at)
      values (${id}, 'orders.picked_up', 'order', ${orderId}, ${JSON.stringify(payload)}::jsonb, now())`);
    await relay.drainOnce();
    return { id, orderId };
  }
  const fixCause = (orderId: string) =>
    db.execute(sql`insert into finance.order_terms (order_id, store_id, subtotal_cents, delivery_fee_cents, commission_bps, commission_cents, merchant_payout_cents)
      values (${orderId}, ${market.storeId}, 500, 150, 1000, 50, 450)`);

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
    admin = await market.account("admin");
    await relay.drainOnce();
  });
  afterAll(async () => {
    await app.close();
    await closeDb();
  });

  it("muestra el evento fallido sin su contenido y, corregida la causa, reintentarlo asienta una sola vez", async () => {
    const { id, orderId } = await failedPickup();
    const before = await list();
    expect(before).toMatchObject({ failedCount: 1, retryingCount: 0 });
    expect(before.events[0]).toMatchObject({ id, type: "orders.picked_up", aggregateId: orderId, status: "failed", attempts: 1, nextAttemptAt: null });
    expect(JSON.stringify((await get(admin)).body)).not.toContain(market.customer.id);

    await fixCause(orderId);
    expect((await post(`${id}/retry`).expect(200)).body).toEqual({ requeued: 1 });
    await relay.drainOnce();
    expect(await entries(orderId)).toEqual(["order_picked_up"]);
    expect((await list()).events).toEqual([]);

    // Ya procesado: repetir el toque no hace nada.
    expect((await post(`${id}/retry`).expect(200)).body).toEqual({ requeued: 0 });
    await relay.drainOnce();
    expect(await entries(orderId)).toEqual(["order_picked_up"]);
  });

  it("reintenta juntos todos los fallidos", async () => {
    const failed = [await failedPickup(), await failedPickup()];
    for (const { orderId } of failed) await fixCause(orderId);
    expect((await post("failed/retry").expect(200)).body).toEqual({ requeued: 2 });
    await relay.drainOnce();
    for (const { orderId } of failed) expect(await entries(orderId)).toEqual(["order_picked_up"]);
    expect(await list()).toMatchObject({ failedCount: 0, events: [] });
  });

  it("un evento que aún se reintenta aparece con su próxima hora", async () => {
    const { id } = await failedPickup();
    await db.execute(sql`update platform.outbox_events set dead_at = null where id = ${id}`);
    const { retryingCount, events } = await list();
    expect(retryingCount).toBe(1);
    expect(events.find((x) => x.id === id)).toMatchObject({ status: "retrying", nextAttemptAt: expect.any(String) });
  });

  it("solo administración; un id inexistente es 404", async () => {
    await post(`${uuidv7()}/retry`).expect(404);
    await post("no-es-un-id/retry").expect(400);
    await get(market.merchant).expect(403);
    await post("failed/retry", market.customer).expect(403);
    await post(`${uuidv7()}/retry`, market.customer).expect(403);
  });
});
