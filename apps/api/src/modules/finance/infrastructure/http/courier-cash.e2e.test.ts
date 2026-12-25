import type { INestApplication } from "@nestjs/common";
import { courierCashResponseSchema } from "@delivery/shared";
import { Test } from "@nestjs/testing";
import { eq } from "drizzle-orm";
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

// Cada entrega de prueba deja $0,50 de comisión: con este tope, la segunda lo alcanza.
const env = loadEnv({
  DATABASE_URL: "postgresql://u:p@localhost:5432/postgres",
  SUPABASE_URL: "https://abc.supabase.co",
  SUPABASE_SECRET_KEY: "sb_secret_x",
  LOG_LEVEL: "silent",
  COURIER_CASH_LIMIT_CENTS: "100",
});

describe("GET /v1/courier/me/cash y tope de deuda", () => {
  let app: INestApplication;
  let db: Db;
  let closeDb: () => Promise<void>;
  let relay: OutboxRelay;
  let market: Awaited<ReturnType<typeof marketplace>>;
  const tokens = new FakeAccessTokenVerifier();
  const http = () => request(app.getHttpServer());
  const act = (c: TestAccount, deliveryId: string, action: string, body: object = {}, key = uuidv7()) =>
    http().post(`/v1/courier/deliveries/${deliveryId}/${action}`).set(c.auth).set("Idempotency-Key", key).send(body);
  const cashOf = async (c: TestAccount) => courierCashResponseSchema.parse((await http().get("/v1/courier/me/cash").set(c.auth).expect(200)).body);

  async function openDelivery() {
    const { orderId, totalCents } = await market.placeOrder();
    await market.merchantAction(orderId, "accept", { prepMinutes: 20 });
    await relay.drainOnce();
    const [row] = await db.select().from(deliveries).where(eq(deliveries.orderId, orderId));
    return { orderId, deliveryId: row!.id, cashCollected: { cents: totalCents, currency: "USD" } };
  }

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

  it("empieza al día, muestra sus movimientos y en el tope no puede aceptar más", async () => {
    const courier = await market.account("courier");
    await http().put("/v1/courier/me/availability").set(courier.auth).send({ online: true }).expect(200);
    expect(await cashOf(courier)).toMatchObject({ side: "settled", balance: { cents: 0 }, limit: { cents: 100 }, canAccept: true, entries: [] });

    let last = { deliveryId: "", key: "" };
    for (let i = 0; i < 2; i++) {
      const { deliveryId, cashCollected } = await openDelivery();
      last = { deliveryId, key: uuidv7() };
      await act(courier, deliveryId, "accept", {}, last.key).expect(200);
      await act(courier, deliveryId, "pickup").expect(200);
      await act(courier, deliveryId, "deliver", { cashCollected }).expect(200);
      await relay.drainOnce();
    }

    const cash = await cashOf(courier);
    expect(cash).toMatchObject({ side: "owes", balance: { cents: 100 }, canAccept: false });
    expect(cash.entries.slice(0, 2).map((e) => [e.kind, e.effect, e.amount.cents])).toEqual([
      ["order_delivered", "increases_debt", 500],
      ["order_picked_up", "decreases_debt", 450],
    ]);

    const next = await openDelivery();
    expect((await act(courier, next.deliveryId, "accept").expect(409)).body.code).toBe("CASH_LIMIT_REACHED");
    // Reintentar una aceptación que ya se aplicó no se bloquea por el tope.
    await act(courier, last.deliveryId, "accept", {}, last.key).expect(200);
  });

  it("solo un repartidor puede consultarlo", async () => {
    await http().get("/v1/courier/me/cash").expect(401);
    await http().get("/v1/courier/me/cash").set(market.customer.auth).expect(403);
  });
});
