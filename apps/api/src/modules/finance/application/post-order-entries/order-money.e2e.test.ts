import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { eq, sql } from "drizzle-orm";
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
import { deliveries } from "../../../dispatch/infrastructure/persistence/dispatch.schema.js";
import { ACCESS_TOKEN_VERIFIER } from "../../../identity/domain/ports/access-token-verifier.js";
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

  // Comida $5,00, envío $1,50 y 10 % de comisión: paga $4,50 al local y termina debiendo $0,50.
  it("retiro y entrega dejan al repartidor debiendo solo la comisión, también si el evento se repite", async () => {
    const { orderId, totalCents } = await market.placeOrder();
    await market.merchantAction(orderId, "accept", { prepMinutes: 20 });
    await relay.drainOnce();
    const [delivery] = await db.select().from(deliveries).where(eq(deliveries.orderId, orderId));
    const courier = await market.account("courier");
    await request(app.getHttpServer()).put("/v1/courier/me/availability").set(courier.auth).send({ online: true }).expect(200);
    await act(courier, delivery!.id, "accept").expect(200);

    await act(courier, delivery!.id, "pickup").expect(200);
    await relay.drainOnce();
    expect(await balance(courier)).toEqual(["in_favor", 450]);

    await act(courier, delivery!.id, "deliver", { cashCollected: { cents: totalCents, currency: "USD" } }).expect(200);
    await relay.drainOnce();
    expect(await balance(courier)).toEqual(["owes", 50]);

    // Reentrega saltando el inbox: la clave del asiento evita duplicar dinero.
    await db.execute(sql`delete from platform.processed_events where consumer = 'finance.post_order_entries'`);
    await db.execute(sql`update platform.outbox_events set published_at = null where aggregate_id = ${orderId}`);
    await relay.drainOnce();
    expect(await balance(courier)).toEqual(["owes", 50]);
  });
});
