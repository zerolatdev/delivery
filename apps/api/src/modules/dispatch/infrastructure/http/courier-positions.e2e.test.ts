import type { INestApplication } from "@nestjs/common";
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
import { ACCESS_TOKEN_VERIFIER } from "../../../identity/domain/ports/access-token-verifier.js";
import { courierPositions, deliveries } from "../persistence/dispatch.schema.js";

const env = loadEnv({
  DATABASE_URL: "postgresql://u:p@localhost:5432/postgres",
  SUPABASE_URL: "https://abc.supabase.co",
  SUPABASE_SECRET_KEY: "sb_secret_x",
  LOG_LEVEL: "silent",
});

describe("POST /v1/courier/me/positions", () => {
  let app: INestApplication;
  let db: Db;
  let closeDb: () => Promise<void>;
  let relay: OutboxRelay;
  let market: Awaited<ReturnType<typeof marketplace>>;
  const tokens = new FakeAccessTokenVerifier();
  const http = () => request(app.getHttpServer());
  const fix = (offsetMs: number, accuracyM = 12) => ({
    lat: -4.8686,
    lng: -79.1325,
    accuracyM,
    recordedAt: new Date(Date.now() + offsetMs).toISOString(),
  });
  const send = (c: TestAccount, fixes: object[]) => http().post("/v1/courier/me/positions").set(c.auth).send({ fixes });

  async function courierWithDelivery() {
    const courier = await market.account("courier");
    await http().put("/v1/courier/me/availability").set(courier.auth).send({ online: true }).expect(200);
    const { orderId } = await market.placeOrder();
    await market.merchantAction(orderId, "accept", { prepMinutes: 20 });
    await relay.drainOnce();
    const [d] = await db.select().from(deliveries).where(eq(deliveries.orderId, orderId));
    await http().post(`/v1/courier/deliveries/${d!.id}/accept`).set(courier.auth).set("Idempotency-Key", uuidv7()).expect(200);
    return { courier, deliveryId: d!.id };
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

  it("guarda las lecturas ligadas a la entrega, descarta las malas y un reenvío no duplica", async () => {
    const { courier, deliveryId } = await courierWithDelivery();
    const batch = [fix(-20_000), fix(-10_000), fix(-5_000, 250), fix(10 * 60_000)];
    const first = await send(courier, batch).expect(200);
    expect(first.body).toEqual({ accepted: 2, rejected: { inaccurate: 1, clockAhead: 1 } });
    await send(courier, batch).expect(200);
    const rows = await db.select().from(courierPositions).where(eq(courierPositions.courierId, courier.id));
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.deliveryId === deliveryId)).toBe(true);
  });

  it("sin entrega en curso se rechaza el lote y no se guarda nada (D13)", async () => {
    const courier = await market.account("courier");
    await http().put("/v1/courier/me/availability").set(courier.auth).send({ online: true }).expect(200);
    expect((await send(courier, [fix(0)]).expect(409)).body.code).toBe("NO_ACTIVE_DELIVERY");
    expect(await db.select().from(courierPositions).where(eq(courierPositions.courierId, courier.id))).toHaveLength(0);
  });

  it("solo repartidores; lote vacío o coordenadas inválidas → 400", async () => {
    await send(market.customer, [fix(0)]).expect(403);
    const { courier } = await courierWithDelivery();
    await send(courier, []).expect(400);
    await send(courier, [{ ...fix(0), lat: 95 }]).expect(400);
  });
});
