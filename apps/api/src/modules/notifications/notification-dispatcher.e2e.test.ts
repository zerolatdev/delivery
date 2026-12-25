import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { eq, sql } from "drizzle-orm";
import request from "supertest";
import { v7 as uuidv7 } from "uuid";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { FakeAccessTokenVerifier } from "../../../test/fakes/fake-access-token-verifier.js";
import { FakeAuthProvider } from "../../../test/fakes/fake-auth-provider.js";
import { FakePushSender } from "../../../test/fakes/fake-push-sender.js";
import { createTestDb } from "../../../test/test-db.js";
import { AppModule } from "../../app.module.js";
import { loadEnv } from "../../platform/config/env.js";
import { ENV } from "../../platform/config/index.js";
import { DB, type Db, UNIT_OF_WORK, type UnitOfWork } from "../../platform/db/index.js";
import { OUTBOX_WRITER, type OutboxWriter, OutboxRelay } from "../../platform/outbox/index.js";
import { ok } from "../../shared-kernel/index.js";
import { AUTH_PROVIDER } from "../identity/domain/ports/auth-provider.js";
import { ACCESS_TOKEN_VERIFIER } from "../identity/domain/ports/access-token-verifier.js";
import { accountRoles, accounts } from "../identity/infrastructure/persistence/identity.schema.js";
import { PUSH_SENDER } from "./domain/ports/push-sender.js";
import { notificationLog, pushDevices } from "./schema.js";

const env = loadEnv({
  DATABASE_URL: "postgresql://u:p@localhost:5432/postgres",
  SUPABASE_URL: "https://abc.supabase.co",
  SUPABASE_SECRET_KEY: "sb_secret_x",
  LOG_LEVEL: "silent",
});

describe("eventos de pedido → avisos push al cliente", () => {
  let app: INestApplication;
  let db: Db;
  let closeDb: () => Promise<void>;
  let relay: OutboxRelay;
  const tokens = new FakeAccessTokenVerifier();
  const push = new FakePushSender();

  async function customerWithPhone() {
    const id = uuidv7();
    await db.insert(accounts).values({ id, email: `${id}@example.com`, status: "active" });
    await db.insert(accountRoles).values({ accountId: id, role: "customer", status: "approved" });
    const token = tokens.issue(id);
    const device = `ExponentPushToken[${uuidv7()}]`;
    await request(app.getHttpServer())
      .put("/v1/me/push-devices")
      .set("Authorization", `Bearer ${token}`)
      .send({ token: device, platform: "android", installationId: uuidv7() })
      .expect(200);
    return { id, token, device };
  }

  async function publish(type: `orders.${string}`, customerId: string, actorType = "merchant") {
    const orderId = uuidv7();
    await app.get<UnitOfWork>(UNIT_OF_WORK).run(async () => {
      await app.get<OutboxWriter>(OUTBOX_WRITER).append([{
        type,
        version: 1,
        aggregateType: "order",
        aggregateId: orderId,
        occurredAt: new Date(),
        payload: { orderId, storeId: uuidv7(), customerId, actorType, fromStatus: "PLACED", status: "X", totalCents: 1250 },
      }]);
      return ok(undefined);
    });
    return orderId;
  }
  const logOf = (accountId: string) => db.select().from(notificationLog).where(eq(notificationLog.accountId, accountId));

  beforeAll(async () => {
    ({ db, close: closeDb } = await createTestDb());
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ENV)
      .useValue(env)
      .overrideProvider(DB)
      .useValue(db)
      .overrideProvider(ACCESS_TOKEN_VERIFIER)
      .useValue(tokens)
      .overrideProvider(AUTH_PROVIDER)
      .useValue(new FakeAuthProvider())
      .overrideProvider(PUSH_SENDER)
      .useValue(push)
      .compile();
    app = moduleRef.createNestApplication({ logger: false });
    app.setGlobalPrefix("v1");
    await app.init();
    relay = app.get(OutboxRelay);
  });
  beforeEach(() => {
    push.sent.length = 0;
    push.outcomeFor = (m) => ({ status: "accepted", ticketId: `ticket-${m.to}` });
  });
  afterAll(async () => {
    await app.close();
    await closeDb();
  });

  it("pedido aceptado → un aviso sin datos personales y una fila 'sent' en el registro", async () => {
    const ana = await customerWithPhone();
    const orderId = await publish("orders.accepted", ana.id);
    await relay.drainOnce();

    expect(push.sent).toEqual([
      { to: ana.device, title: "Pedido aceptado", body: "El local ya está preparando tu pedido.", data: { type: "orders.accepted", orderId } },
    ]);
    expect(await logOf(ana.id)).toMatchObject([{ templateKey: "orders.accepted", status: "sent", devices: 1, ticketId: `ticket-${ana.device}` }]);
  });

  it("un evento entregado dos veces se envía una sola vez", async () => {
    const ana = await customerWithPhone();
    const orderId = await publish("orders.picked_up", ana.id);
    await relay.drainOnce();
    await db.execute(sql`update platform.outbox_events set published_at = null where aggregate_id = ${orderId}`);
    await relay.drainOnce();
    expect(push.sent).toHaveLength(1);
  });

  it("el cliente que cancela no recibe aviso de su propia cancelación; si cancela el local, sí", async () => {
    const ana = await customerWithPhone();
    await publish("orders.cancelled", ana.id, "customer");
    await relay.drainOnce();
    expect(push.sent).toEqual([]);
    await publish("orders.cancelled", ana.id, "merchant");
    await relay.drainOnce();
    expect(push.sent.map((m) => m.title)).toEqual(["Pedido cancelado"]);
  });

  it("token inválido → se borra el dispositivo y el aviso queda 'failed' sin reintentos", async () => {
    const ana = await customerWithPhone();
    push.outcomeFor = () => ({ status: "invalid_token" });
    const orderId = await publish("orders.delivery_failed", ana.id);
    await relay.drainOnce();

    expect(await db.select().from(pushDevices).where(eq(pushDevices.accountId, ana.id))).toEqual([]);
    expect(await logOf(ana.id)).toMatchObject([{ status: "failed", devices: 1 }]);
    const event = await db.execute<{ published: boolean }>(
      sql`select published_at is not null as published from platform.outbox_events where aggregate_id = ${orderId}`,
    );
    expect(event.rows).toEqual([{ published: true }]);
  });

  it("Expo caído → no queda registro y el relay reintenta; al volver, se envía una vez", async () => {
    const ana = await customerWithPhone();
    push.outcomeFor = () => ({ status: "failed", retryable: true, reason: "http 503" });
    const orderId = await publish("orders.rejected", ana.id);
    await relay.drainOnce();
    expect(await logOf(ana.id)).toEqual([]);

    push.outcomeFor = () => ({ status: "accepted", ticketId: "t" });
    await db.execute(sql`update platform.outbox_events set available_at = now() where aggregate_id = ${orderId}`);
    await relay.drainOnce();
    expect(push.sent).toHaveLength(1);
    expect(await logOf(ana.id)).toMatchObject([{ status: "sent" }]);
  });

  it("sin dispositivos se registra 'no_devices'; al eliminar la cuenta el registro queda sin account_id", async () => {
    const id = uuidv7();
    await db.insert(accounts).values({ id, email: `${id}@example.com`, status: "active" });
    await db.insert(accountRoles).values({ accountId: id, role: "customer", status: "approved" });
    await publish("orders.accepted", id);
    await relay.drainOnce();
    expect(await logOf(id)).toMatchObject([{ status: "no_devices", devices: 0 }]);

    await request(app.getHttpServer()).delete("/v1/me").set("Authorization", `Bearer ${tokens.issue(id)}`).expect(202);
    await relay.drainOnce();
    expect(await logOf(id)).toEqual([]);
  });
});
