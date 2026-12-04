import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { eq } from "drizzle-orm";
import request from "supertest";
import { v7 as uuidv7 } from "uuid";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FakeAccessTokenVerifier } from "../../../../../test/fakes/fake-access-token-verifier.js";
import { FakeAuthProvider } from "../../../../../test/fakes/fake-auth-provider.js";
import { createTestDb } from "../../../../../test/test-db.js";
import { AppModule } from "../../../../app.module.js";
import { loadEnv } from "../../../../platform/config/env.js";
import { ENV } from "../../../../platform/config/index.js";
import { DB, type Db } from "../../../../platform/db/index.js";
import { GeoPoint } from "../../../../shared-kernel/index.js";
import { AUTH_PROVIDER } from "../../../identity/domain/ports/auth-provider.js";
import { ACCESS_TOKEN_VERIFIER } from "../../../identity/domain/ports/access-token-verifier.js";
import { accountRoles, accounts } from "../../../identity/infrastructure/persistence/identity.schema.js";
import { availabilitySessions, deliveries } from "../persistence/dispatch.schema.js";

const env = loadEnv({
  DATABASE_URL: "postgresql://u:p@localhost:5432/postgres",
  SUPABASE_URL: "https://abc.supabase.co",
  SUPABASE_SECRET_KEY: "sb_secret_x",
  LOG_LEVEL: "silent",
});
const point = (lat: number, lng: number) => {
  const p = GeoPoint.create(lat, lng);
  if (!p.ok) throw new Error("punto inválido");
  return p.value;
};

describe("PUT/GET /v1/courier/me/availability", () => {
  let app: INestApplication;
  let db: Db;
  let closeDb: () => Promise<void>;
  const tokens = new FakeAccessTokenVerifier();

  async function account(role: "courier" | "customer" = "courier") {
    const id = uuidv7();
    await db.insert(accounts).values({ id, email: `${id}@example.com`, status: "active" });
    await db.insert(accountRoles).values({ accountId: id, role, status: "approved" });
    return { id, token: tokens.issue(id) };
  }
  const put = (token: string, online: boolean) =>
    request(app.getHttpServer()).put("/v1/courier/me/availability").set("Authorization", `Bearer ${token}`).send({ online });
  const get = (token: string) => request(app.getHttpServer()).get("/v1/courier/me/availability").set("Authorization", `Bearer ${token}`);
  const sessionsOf = (courierId: string) => db.select().from(availabilitySessions).where(eq(availabilitySessions.courierId, courierId));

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
  });
  afterAll(async () => {
    await app.close();
    await closeDb();
  });

  it("entrar en turno dos veces deja un solo turno abierto con el mismo inicio", async () => {
    const ana = await account();
    expect((await get(ana.token).expect(200)).body).toEqual({ online: false, onlineSince: null });
    const first = (await put(ana.token, true).expect(200)).body;
    const second = (await put(ana.token, true).expect(200)).body;
    expect(first.online).toBe(true);
    expect(second).toEqual(first);
    expect(await sessionsOf(ana.id)).toHaveLength(1);
  });

  it("salir de turno cierra el turno; repetirlo no falla; volver abre otro", async () => {
    const ana = await account();
    await put(ana.token, true).expect(200);
    expect((await put(ana.token, false).expect(200)).body).toEqual({ online: false, onlineSince: null });
    await put(ana.token, false).expect(200);
    await put(ana.token, true).expect(200);
    const sessions = await sessionsOf(ana.id);
    expect(sessions).toHaveLength(2);
    expect(sessions.filter((s) => s.endedAt === null)).toHaveLength(1);
  });

  it("con una entrega en curso no puede salir de turno → 409 HAS_ACTIVE_DELIVERY", async () => {
    const ana = await account();
    await put(ana.token, true).expect(200);
    await db.insert(deliveries).values({
      id: uuidv7(),
      orderId: uuidv7(),
      customerId: uuidv7(),
      merchantName: "Asadero El Cerro",
      pickupPoint: point(-4.8686, -79.1325),
      dropoffPoint: point(-4.87, -79.13),
      dropoffReference: "Casa verde",
      cashToCollectCents: 1250,
      status: "ASSIGNED",
      courierId: ana.id,
      version: 2,
      openedAt: new Date(),
      assignedAt: new Date(),
    });
    const res = await put(ana.token, false).expect(409);
    expect(res.body.code).toBe("HAS_ACTIVE_DELIVERY");
    expect((await get(ana.token).expect(200)).body.online).toBe(true);
  });

  it("solo repartidores: un cliente recibe 403; sin sesión 401", async () => {
    const cliente = await account("customer");
    await put(cliente.token, true).expect(403);
    await request(app.getHttpServer()).put("/v1/courier/me/availability").send({ online: true }).expect(401);
  });
});
