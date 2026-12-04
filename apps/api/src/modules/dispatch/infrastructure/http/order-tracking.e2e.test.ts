import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { eq } from "drizzle-orm";
import request from "supertest";
import { v7 as uuidv7 } from "uuid";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FakeAccessTokenVerifier } from "../../../../../test/fakes/fake-access-token-verifier.js";
import { marketplace } from "../../../../../test/fixtures/marketplace.js";
import { createTestDb } from "../../../../../test/test-db.js";
import { AppModule } from "../../../../app.module.js";
import { loadEnv } from "../../../../platform/config/env.js";
import { ENV } from "../../../../platform/config/index.js";
import { DB, type Db } from "../../../../platform/db/index.js";
import { OutboxRelay } from "../../../../platform/outbox/index.js";
import { ACCESS_TOKEN_VERIFIER } from "../../../identity/domain/ports/access-token-verifier.js";
import { deliveries } from "../persistence/dispatch.schema.js";

const env = loadEnv({
  DATABASE_URL: "postgresql://u:p@localhost:5432/postgres",
  SUPABASE_URL: "https://abc.supabase.co",
  SUPABASE_SECRET_KEY: "sb_secret_x",
  LOG_LEVEL: "silent",
});

describe("GET /v1/orders/:id/tracking", () => {
  let app: INestApplication;
  let db: Db;
  let closeDb: () => Promise<void>;
  let relay: OutboxRelay;
  let market: Awaited<ReturnType<typeof marketplace>>;
  const tokens = new FakeAccessTokenVerifier();
  const http = () => request(app.getHttpServer());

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

  it("sin posición antes del retiro; en camino, última lectura con ETA; otro cliente → 404", async () => {
    const { orderId } = await market.placeOrder();
    const track = () => http().get(`/v1/orders/${orderId}/tracking`).set(market.customer.auth);
    // Aún sin entrega (el comercio no aceptó).
    expect((await track().expect(404)).body.code).toBe("DELIVERY_NOT_FOUND");

    await market.merchantAction(orderId, "accept", { prepMinutes: 20 });
    await relay.drainOnce();
    expect((await track().expect(200)).body).toEqual({ status: "OPEN", position: null, stale: false, etaSeconds: null });

    const courier = await market.account("courier");
    await http().put("/v1/courier/me/availability").set(courier.auth).send({ online: true }).expect(200);
    const [d] = await db.select().from(deliveries).where(eq(deliveries.orderId, orderId));
    const act = (a: string) => http().post(`/v1/courier/deliveries/${d!.id}/${a}`).set(courier.auth).set("Idempotency-Key", uuidv7());
    await act("accept").expect(200);
    const at = (lat: number, ms: number) => ({ lat, lng: -79.1318, accuracyM: 10, recordedAt: new Date(Date.now() - ms).toISOString() });
    await http().post("/v1/courier/me/positions").set(courier.auth).send({ fixes: [at(-4.86, 30_000)] }).expect(200);
    // Asignada: el repartidor aún no se muestra.
    expect((await track().expect(200)).body).toMatchObject({ status: "ASSIGNED", position: null });

    await market.merchantAction(orderId, "ready");
    await act("pickup").expect(200);
    // Lote desordenado: manda la hora del teléfono, no el orden de llegada.
    await http().post("/v1/courier/me/positions").set(courier.auth).send({ fixes: [at(-4.8650, 5_000), at(-4.8600, 20_000)] }).expect(200);
    const body = (await track().expect(200)).body;
    expect(body).toMatchObject({ status: "PICKED_UP", position: { location: { lat: -4.865, lng: -79.1318 } }, stale: false });
    expect(body.etaSeconds).toBeGreaterThan(0);

    const other = await market.account("customer");
    expect((await http().get(`/v1/orders/${orderId}/tracking`).set(other.auth).expect(404)).body.code).toBe("DELIVERY_NOT_FOUND");
    await http().get(`/v1/orders/${orderId}/tracking`).set(courier.auth).expect(403);
  });
});
