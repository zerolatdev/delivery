import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { eq } from "drizzle-orm";
import request from "supertest";
import { v7 as uuidv7 } from "uuid";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { FakeAccessTokenVerifier } from "../../../test/fakes/fake-access-token-verifier.js";
import { FakePushSender } from "../../../test/fakes/fake-push-sender.js";
import { marketplace, type TestAccount } from "../../../test/fixtures/marketplace.js";
import { createTestDb } from "../../../test/test-db.js";
import { AppModule } from "../../app.module.js";
import { loadEnv } from "../../platform/config/env.js";
import { ENV } from "../../platform/config/index.js";
import { DB, type Db } from "../../platform/db/index.js";
import { OutboxRelay } from "../../platform/outbox/index.js";
import { ACCESS_TOKEN_VERIFIER } from "../identity/domain/ports/access-token-verifier.js";
import { deliveries } from "../dispatch/infrastructure/persistence/dispatch.schema.js";
import { PUSH_SENDER } from "./domain/ports/push-sender.js";

const env = loadEnv({
  DATABASE_URL: "postgresql://u:p@localhost:5432/postgres",
  SUPABASE_URL: "https://abc.supabase.co",
  SUPABASE_SECRET_KEY: "sb_secret_x",
  LOG_LEVEL: "silent",
});

describe("avisos del despacho: entrega nueva, repartidor asignado, entrega cancelada", () => {
  let app: INestApplication;
  let db: Db;
  let closeDb: () => Promise<void>;
  let relay: OutboxRelay;
  let market: Awaited<ReturnType<typeof marketplace>>;
  const tokens = new FakeAccessTokenVerifier();
  const push = new FakePushSender();
  const http = () => request(app.getHttpServer());
  const phones = new Map<string, string>();

  async function withPhone(account: TestAccount) {
    const token = `ExponentPushToken[${uuidv7()}]`;
    await http().put("/v1/me/push-devices").set(account.auth).send({ token, platform: "android", installationId: uuidv7() }).expect(200);
    phones.set(token, account.id);
    return account;
  }
  async function courier(online: boolean) {
    const c = await withPhone(await market.account("courier"));
    if (online) await http().put("/v1/courier/me/availability").set(c.auth).send({ online: true }).expect(200);
    return c;
  }
  /** Quién recibió cada título (por cuenta). */
  const received = (title: string) => push.sent.filter((m) => m.title === title).map((m) => phones.get(m.to));
  /** El relay procesa en tandas: los eventos que generan otros eventos necesitan otra vuelta. */
  const drain = async () => {
    while ((await relay.drainOnce()) > 0);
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
      .overrideProvider(PUSH_SENDER)
      .useValue(push)
      .compile();
    app = moduleRef.createNestApplication({ logger: false });
    app.setGlobalPrefix("v1");
    await app.init();
    relay = app.get(OutboxRelay);
    market = await marketplace(app, db, tokens);
    await withPhone(market.customer);
  });
  beforeEach(() => {
    push.sent.length = 0;
  });
  afterAll(async () => {
    await app.close();
    await closeDb();
  });

  it("entrega nueva → solo repartidores en turno y libres; al tomarla, aviso al cliente; si se cancela, aviso al repartidor", async () => {
    const libre = await courier(true);
    const fueraDeTurno = await courier(false);

    const { orderId } = await market.placeOrder();
    await market.merchantAction(orderId, "accept", { prepMinutes: 20 });
    await drain();
    expect(received("Pedido aceptado")).toEqual([market.customer.id]);
    expect(received("Nueva entrega disponible")).toContain(libre.id);
    expect(received("Nueva entrega disponible")).not.toContain(fueraDeTurno.id);

    const [delivery] = await db.select().from(deliveries).where(eq(deliveries.orderId, orderId));
    await http().post(`/v1/courier/deliveries/${delivery!.id}/accept`).set(libre.auth).set("Idempotency-Key", uuidv7()).expect(200);
    await drain();
    expect(received("Un repartidor tomó tu pedido")).toEqual([market.customer.id]);

    await market.merchantAction(orderId, "cancel", { reasonCode: "OUT_OF_STOCK" });
    await drain();
    expect(received("Pedido cancelado")).toEqual([market.customer.id]);
    expect(received("Entrega cancelada")).toEqual([libre.id]);
  });

  it("un repartidor con entrega en curso no recibe avisos de entregas nuevas", async () => {
    const ocupado = await courier(true);
    const first = await market.placeOrder();
    await market.merchantAction(first.orderId, "accept", { prepMinutes: 20 });
    await drain();
    const [delivery] = await db.select().from(deliveries).where(eq(deliveries.orderId, first.orderId));
    await http().post(`/v1/courier/deliveries/${delivery!.id}/accept`).set(ocupado.auth).set("Idempotency-Key", uuidv7()).expect(200);
    await drain();
    push.sent.length = 0;

    const second = await market.placeOrder();
    await market.merchantAction(second.orderId, "accept", { prepMinutes: 20 });
    await drain();
    expect(received("Nueva entrega disponible")).not.toContain(ocupado.id);
  });
});
