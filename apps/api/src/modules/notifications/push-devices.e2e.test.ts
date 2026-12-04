import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { eq } from "drizzle-orm";
import request from "supertest";
import { v7 as uuidv7 } from "uuid";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FakeAccessTokenVerifier } from "../../../test/fakes/fake-access-token-verifier.js";
import { FakeAuthProvider } from "../../../test/fakes/fake-auth-provider.js";
import { createTestDb } from "../../../test/test-db.js";
import { AppModule } from "../../app.module.js";
import { loadEnv } from "../../platform/config/env.js";
import { ENV } from "../../platform/config/index.js";
import { DB, type Db } from "../../platform/db/index.js";
import { OutboxRelay } from "../../platform/outbox/index.js";
import { AUTH_PROVIDER } from "../identity/domain/ports/auth-provider.js";
import { ACCESS_TOKEN_VERIFIER } from "../identity/domain/ports/access-token-verifier.js";
import { accountRoles, accounts } from "../identity/infrastructure/persistence/identity.schema.js";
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

  const call = (method: "put" | "delete", path: string, token: string) =>
    request(app.getHttpServer())[method](path).set("Authorization", `Bearer ${token}`);
  const register = (token: string, pushToken: string, platform = "android") =>
    call("put", "/v1/me/push-devices", token).send({ token: pushToken, platform });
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
  const expoToken = () => `ExponentPushToken[${uuidv7()}]`;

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
    const device = expoToken();
    await register(me.token, device).expect(204);
    await register(me.token, device, "ios").expect(204);
    const rows = await db.select().from(pushDevices).where(eq(pushDevices.token, device));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.platform).toBe("ios");
  });

  it("un repartidor también registra su dispositivo; sin sesión → 401; token inválido → 400", async () => {
    const courier = await account("courier");
    await register(courier.token, expoToken()).expect(204);
    await request(app.getHttpServer()).put("/v1/me/push-devices").send({ token: expoToken(), platform: "ios" }).expect(401);
    await register(courier.token, "no-es-de-expo").expect(400);
  });

  it("si otra cuenta inicia sesión en el mismo dispositivo, el token pasa a esa cuenta", async () => {
    const ana = await account();
    const luis = await account();
    const device = expoToken();
    await register(ana.token, device).expect(204);
    await register(luis.token, device).expect(204);
    expect(await devicesOf(ana.id)).toEqual([]);
    expect(await devicesOf(luis.id)).toEqual([device]);
  });

  it("borrar solo afecta tokens propios y es idempotente", async () => {
    const ana = await account();
    const luis = await account();
    const device = expoToken();
    await register(ana.token, device).expect(204);
    await unregister(luis.token, device).expect(204);
    expect(await devicesOf(ana.id)).toEqual([device]);
    await unregister(ana.token, device).expect(204);
    await unregister(ana.token, device).expect(204);
    expect(await devicesOf(ana.id)).toEqual([]);
  });

  it("borrar la cuenta borra sus dispositivos tras un ciclo del relay", async () => {
    const me = await account();
    const other = await account();
    await register(me.token, expoToken()).expect(204);
    await register(other.token, expoToken()).expect(204);
    await request(app.getHttpServer()).delete("/v1/me").set("Authorization", `Bearer ${me.token}`).expect(202);
    await relay.drainOnce();
    expect(await devicesOf(me.id)).toEqual([]);
    expect(await devicesOf(other.id)).toHaveLength(1);
  });
});
