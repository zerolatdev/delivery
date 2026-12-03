import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { customerProfileResponseSchema } from "@delivery/shared";
import { eq } from "drizzle-orm";
import request from "supertest";
import { v7 as uuidv7 } from "uuid";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FakeAccessTokenVerifier } from "../../../../../test/fakes/fake-access-token-verifier.js";
import { createTestDb } from "../../../../../test/test-db.js";
import { AppModule } from "../../../../app.module.js";
import { loadEnv } from "../../../../platform/config/env.js";
import { ENV } from "../../../../platform/config/index.js";
import { DB, type Db } from "../../../../platform/db/index.js";
import { ACCESS_TOKEN_VERIFIER } from "../../../identity/domain/ports/access-token-verifier.js";
import { accountRoles, accounts } from "../../../identity/infrastructure/persistence/identity.schema.js";
import { customerProfiles } from "../persistence/customers.schema.js";

const env = loadEnv({
  DATABASE_URL: "postgresql://u:p@localhost:5432/postgres",
  SUPABASE_URL: "https://abc.supabase.co",
  SUPABASE_SECRET_KEY: "sb_secret_x",
  LOG_LEVEL: "silent",
});

describe("GET y PATCH /v1/me/profile", () => {
  let app: INestApplication;
  let db: Db;
  let closeDb: () => Promise<void>;
  const tokens = new FakeAccessTokenVerifier();

  async function customer(profile: { fullName: string; phone: string; phoneVerifiedAt?: Date } | null, role = "customer" as const) {
    const id = uuidv7();
    await db.insert(accounts).values({ id, email: `${id}@example.com`, status: "active" });
    await db.insert(accountRoles).values({ accountId: id, role, status: "approved" });
    if (profile) await db.insert(customerProfiles).values({ accountId: id, ...profile });
    return { id, token: tokens.issue(id) };
  }
  const get = (token?: string) => {
    const req = request(app.getHttpServer()).get("/v1/me/profile");
    return token ? req.set("Authorization", `Bearer ${token}`) : req;
  };
  const patch = (token: string, body: object) =>
    request(app.getHttpServer()).patch("/v1/me/profile").set("Authorization", `Bearer ${token}`).send(body);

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
  });
  afterAll(async () => {
    await app.close();
    await closeDb();
  });

  it("devuelve el perfil con el celular sin verificar", async () => {
    const me = await customer({ fullName: "Ana Pérez", phone: "+593991234567" });
    const res = await get(me.token);
    expect(res.status).toBe(200);
    expect(customerProfileResponseSchema.parse(res.body)).toEqual({
      profile: { fullName: "Ana Pérez", phone: "+593991234567", phoneVerified: false },
    });
  });

  it("corrige el nombre; cambiar el celular lo deja sin verificar", async () => {
    const me = await customer({ fullName: "Ana Peres", phone: "+593991234567", phoneVerifiedAt: new Date() });
    expect((await patch(me.token, { fullName: "Ana Pérez" })).body).toEqual({
      profile: { fullName: "Ana Pérez", phone: "+593991234567", phoneVerified: true },
    });
    expect((await patch(me.token, { phone: "098 765 4321" })).body).toEqual({
      profile: { fullName: "Ana Pérez", phone: "+593987654321", phoneVerified: false },
    });
    const [row] = await db.select().from(customerProfiles).where(eq(customerProfiles.accountId, me.id));
    expect(row?.updatedAt.getTime()).toBeGreaterThan(row!.createdAt.getTime() - 1);
  });

  it("sin perfil: GET → null, PATCH parcial → 422 PROFILE_INCOMPLETE, completo → lo crea", async () => {
    const me = await customer(null);
    expect((await get(me.token)).body).toEqual({ profile: null });
    const partial = await patch(me.token, { fullName: "Ana Pérez" });
    expect(partial.status).toBe(422);
    expect(partial.body).toMatchObject({ code: "PROFILE_INCOMPLETE" });
    expect((await patch(me.token, { fullName: "Ana Pérez", phone: "0991234567" })).status).toBe(200);
    expect((await get(me.token)).body.profile).toMatchObject({ phone: "+593991234567" });
  });

  it("body vacío → 400 VALIDATION_FAILED; celular fijo → 400 INVALID_PHONE", async () => {
    const me = await customer({ fullName: "Ana Pérez", phone: "+593991234567" });
    expect((await patch(me.token, {})).body).toMatchObject({ code: "VALIDATION_FAILED" });
    expect((await patch(me.token, { phone: "+593 7 234 5678" })).body).toMatchObject({ code: "INVALID_PHONE" });
  });

  it("sin token → 401; cuenta sin rol customer → 403", async () => {
    expect((await get()).status).toBe(401);
    const courier = await customer(null, "courier" as never);
    expect((await get(courier.token)).status).toBe(403);
  });
});
