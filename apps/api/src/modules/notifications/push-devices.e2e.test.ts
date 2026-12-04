import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { eq } from "drizzle-orm";
import request from "supertest";
import { v7 as uuidv7 } from "uuid";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FakeAccessTokenVerifier } from "../../../test/fakes/fake-access-token-verifier.js";
import { FakeAuthProvider } from "../../../test/fakes/fake-auth-provider.js";
import { FakePushSender } from "../../../test/fakes/fake-push-sender.js";
import { createTestDb } from "../../../test/test-db.js";
import { AppModule } from "../../app.module.js";
import { loadEnv } from "../../platform/config/env.js";
import { ENV } from "../../platform/config/index.js";
import { DB, type Db } from "../../platform/db/index.js";
import { OutboxRelay } from "../../platform/outbox/index.js";
import { AUTH_PROVIDER } from "../identity/domain/ports/auth-provider.js";
import { ACCESS_TOKEN_VERIFIER } from "../identity/domain/ports/access-token-verifier.js";
import { accountRoles, accounts } from "../identity/infrastructure/persistence/identity.schema.js";
import { PUSH_SENDER } from "./domain/ports/push-sender.js";
import { pushDevices } from "./schema.js";

const env = loadEnv({
  DATABASE_URL: "postgresql://u:p@localhost:5432/postgres",
  SUPABASE_URL: "https://abc.supabase.co",
  SUPABASE_SECRET_KEY: "sb_secret_x",
  LOG_LEVEL: "silent",
});

describe("PUT/DELETE /v1/me/push-devices", () => {
  let app: INestApplication;
  let db: Db;
  let closeDb: () => Promise<void>;
  let relay: OutboxRelay;
  const tokens = new FakeAccessTokenVerifier();
  const push = new FakePushSender();

  const call = (method: "put" | "delete", path: string, token: string) =>
    request(app.getHttpServer())[method](path).set("Authorization", `Bearer ${token}`);
  /** Un teléfono: su token de Expo y el installationId que la app guarda en SecureStore. */
  const phone = () => ({ token: `ExponentPushToken[${uuidv7()}]`, installationId: uuidv7() });
  type Phone = ReturnType<typeof phone>;
  const register = (token: string, device: Phone, platform = "android") =>
    call("put", "/v1/me/push-devices", token).send({ ...device, platform });
  const unregister = (token: string, pushToken: string) =>
    call("delete", `/v1/me/push-devices/${encodeURIComponent(pushToken)}`, token);
  const devicesOf = async (accountId: string) =>
    (await db.select().from(pushDevices).where(eq(pushDevices.accountId, accountId))).map((d) => d.token);

  async function account(role: "customer" | "courier" = "customer") {
    const id = uuidv7();
    await db.insert(accounts).values({ id, email: `${id}@example.com`, status: "active" });
    await db.insert(accountRoles).values({ accountId: id, role, status: "approved" });
    return { id, token: tokens.issue(id) };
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
  afterAll(async () => {
    await app.close();
    await closeDb();
  });

  it("registrar el mismo token dos veces deja una fila", async () => {
    const me = await account();
    const device = phone();
    await register(me.token, device).expect(200);
    await register(me.token, device, "ios").expect(200);
    const rows = await db.select().from(pushDevices).where(eq(pushDevices.token, device.token));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.platform).toBe("ios");
  });

  it("un repartidor también registra su dispositivo; sin sesión → 401; token inválido → 400", async () => {
    const courier = await account("courier");
    await register(courier.token, phone()).expect(200);
    await request(app.getHttpServer()).put("/v1/me/push-devices").send({ ...phone(), platform: "ios" }).expect(401);
    await register(courier.token, { ...phone(), token: "no-es-de-expo" }).expect(400);
  });

  it("si otra cuenta inicia sesión en el mismo teléfono, el token pasa a esa cuenta", async () => {
    const ana = await account();
    const luis = await account();
    const device = phone();
    await register(ana.token, device).expect(200);
    await register(luis.token, device).expect(200);
    expect(await devicesOf(ana.id)).toEqual([]);
    expect(await devicesOf(luis.id)).toEqual([device.token]);
  });

  const verify = (token: string, body: { token: string; installationId: string; code: string }) =>
    request(app.getHttpServer()).post("/v1/me/push-devices/verification").set("Authorization", `Bearer ${token}`).send(body);
  /** El código que llegó por push al teléfono que tiene el token. */
  const codeSentTo = (pushToken: string) => push.sent.filter((m) => m.to === pushToken).at(-1)?.data?.code ?? "";

  it("conocer el token no basta: se envía un código al teléfono y sin él no hay transferencia", async () => {
    const ana = await account();
    const intruso = await account();
    const device = phone();
    await register(ana.token, device).expect(200);
    const intento = { token: device.token, installationId: uuidv7() };
    const res = await register(intruso.token, intento).expect(200);
    expect(res.body).toEqual({ status: "verification_sent" });
    expect(push.sent.at(-1)).toMatchObject({ to: device.token, data: { type: "push_device_challenge" } });

    const wrong = await verify(intruso.token, { ...intento, code: "x".repeat(43) }).expect(422);
    expect(wrong.body.code).toBe("PUSH_DEVICE_CHALLENGE_INVALID");
    expect(await devicesOf(ana.id)).toEqual([device.token]);
    expect(await devicesOf(intruso.id)).toEqual([]);
  });

  it("reinstalación en iOS con otra cuenta (mismo token, installationId nuevo): verifica con el código y se queda el token", async () => {
    const ana = await account();
    const luis = await account();
    const device = phone();
    await register(ana.token, device).expect(200);
    const reinstalada = { token: device.token, installationId: uuidv7() };
    expect((await register(luis.token, reinstalada).expect(200)).body).toEqual({ status: "verification_sent" });

    await verify(luis.token, { ...reinstalada, code: codeSentTo(device.token) }).expect(204);
    expect(await devicesOf(ana.id)).toEqual([]);
    expect(await devicesOf(luis.id)).toEqual([device.token]);
    // De un solo uso, y ahora la instalación nueva queda registrada sin otro código.
    await verify(luis.token, { ...reinstalada, code: codeSentTo(device.token) }).expect(422);
    expect((await register(luis.token, reinstalada).expect(200)).body).toEqual({ status: "registered" });
  });

  it("el código es de la cuenta e instalación que lo pidieron; un token recibe como máximo uno por minuto", async () => {
    const ana = await account();
    const luis = await account();
    const intruso = await account();
    const device = phone();
    await register(ana.token, device).expect(200);
    const reinstalada = { token: device.token, installationId: uuidv7() };
    await register(luis.token, reinstalada).expect(200);
    const code = codeSentTo(device.token);
    const enviados = push.sent.length;
    const again = await register(luis.token, reinstalada).expect(200);
    expect(again.body).toMatchObject({ status: "rate_limited" });
    expect(again.body.retryAfterSeconds).toBeGreaterThan(0);
    expect(push.sent).toHaveLength(enviados);

    // Otra cuenta tampoco puede provocar otro aviso al mismo teléfono dentro del minuto.
    const otro = await register(intruso.token, { token: device.token, installationId: uuidv7() }).expect(200);
    expect(otro.body).toEqual({ status: "rate_limited", retryAfterSeconds: 60 }); // fijo: no revela el código de luis
    expect(push.sent).toHaveLength(enviados);

    await verify(intruso.token, { ...reinstalada, code }).expect(422);
    await verify(luis.token, { token: device.token, installationId: uuidv7(), code }).expect(422);
    expect(await devicesOf(ana.id)).toEqual([device.token]);
  });

  it("la misma cuenta puede volver a registrar su token tras reinstalar (installationId nuevo)", async () => {
    const ana = await account();
    const device = phone();
    await register(ana.token, device).expect(200);
    await register(ana.token, { token: device.token, installationId: uuidv7() }).expect(200);
    expect(await devicesOf(ana.id)).toEqual([device.token]);
  });

  it("borrar solo afecta tokens propios y es idempotente", async () => {
    const ana = await account();
    const luis = await account();
    const device = phone();
    await register(ana.token, device).expect(200);
    await unregister(luis.token, device.token).expect(204);
    expect(await devicesOf(ana.id)).toEqual([device.token]);
    await unregister(ana.token, device.token).expect(204);
    await unregister(ana.token, device.token).expect(204);
    expect(await devicesOf(ana.id)).toEqual([]);
  });

  it("borrar la cuenta borra sus dispositivos tras un ciclo del relay", async () => {
    const me = await account();
    const other = await account();
    await register(me.token, phone()).expect(200);
    await register(other.token, phone()).expect(200);
    await request(app.getHttpServer()).delete("/v1/me").set("Authorization", `Bearer ${me.token}`).expect(202);
    await relay.drainOnce();
    expect(await devicesOf(me.id)).toEqual([]);
    expect(await devicesOf(other.id)).toHaveLength(1);
  });

  it("una cuenta no puede desafiar más de 5 tokens por hora", async () => {
    const intruso = await account();
    const victimas = await Promise.all(Array.from({ length: 6 }, async () => {
      const dueña = await account();
      const device = phone();
      await register(dueña.token, device).expect(200);
      return device.token;
    }));
    const antes = push.sent.length;
    const statuses: string[] = [];
    for (const token of victimas) statuses.push((await register(intruso.token, { token, installationId: uuidv7() }).expect(200)).body.status);
    expect(push.sent.length - antes).toBe(5);
    expect(statuses.at(-1)).toBe("rate_limited");
  });
});
