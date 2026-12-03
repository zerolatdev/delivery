import { randomUUID } from "node:crypto";
import { Controller, Get, type INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { meResponseSchema, type Role, type RoleStatus } from "@delivery/shared";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FakeAccessTokenVerifier } from "../../../../../test/fakes/fake-access-token-verifier.js";
import { createTestDb } from "../../../../../test/test-db.js";
import { AppModule } from "../../../../app.module.js";
import { ENV } from "../../../../platform/config/index.js";
import { loadEnv } from "../../../../platform/config/env.js";
import { DB, type Db } from "../../../../platform/db/index.js";
import { RequireRoles } from "../../../../platform/auth/index.js";
import { domainError, err } from "../../../../shared-kernel/index.js";
import { ACCESS_TOKEN_VERIFIER, type AccessTokenVerifier } from "../../domain/ports/access-token-verifier.js";
import { accountRoles, accounts } from "../persistence/identity.schema.js";

@Controller("admin-probe")
class AdminProbeController {
  @RequireRoles("admin")
  @Get()
  get() {
    return { ok: true };
  }
}

const env = loadEnv({
  DATABASE_URL: "postgresql://u:p@localhost:5432/postgres",
  SUPABASE_URL: "https://abc.supabase.co",
  SUPABASE_SECRET_KEY: "sb_secret_x",
  LOG_LEVEL: "silent",
});

describe("autenticación y GET /v1/me", () => {
  let app: INestApplication;
  let db: Db;
  let closeDb: () => Promise<void>;
  const fake = new FakeAccessTokenVerifier();
  let providerDown = false;
  const verifier: AccessTokenVerifier = {
    verify: async (token) =>
      providerDown ? err(domainError("unavailable", "AUTH_PROVIDER_UNAVAILABLE", "caído")) : fake.verify(token),
  };

  async function account(status: "pending" | "active" | "deleted", roles: [Role, RoleStatus][] = []) {
    const id = randomUUID();
    const email = status === "deleted" ? null : `${id.slice(0, 8)}@example.com`;
    await db.insert(accounts).values({ id, email, status });
    for (const [role, roleStatus] of roles) await db.insert(accountRoles).values({ accountId: id, role, status: roleStatus });
    return { id, email, token: fake.issue(id) };
  }

  const get = (path: string, token?: string) => {
    const req = request(app.getHttpServer()).get(path);
    return token ? req.set("Authorization", `Bearer ${token}`) : req;
  };

  beforeAll(async () => {
    const testDb = await createTestDb();
    db = testDb.db;
    closeDb = testDb.close;
    const moduleRef = await Test.createTestingModule({ imports: [AppModule], controllers: [AdminProbeController] })
      .overrideProvider(ENV)
      .useValue(env)
      .overrideProvider(DB)
      .useValue(db)
      .overrideProvider(ACCESS_TOKEN_VERIFIER)
      .useValue(verifier)
      .compile();
    app = moduleRef.createNestApplication({ logger: false });
    app.setGlobalPrefix("v1");
    await app.init();
  });
  afterAll(async () => {
    await app.close();
    await closeDb();
  });

  it("devuelve la cuenta y todos sus roles con su estado", async () => {
    const me = await account("active", [
      ["customer", "approved"],
      ["courier", "pending"],
    ]);
    const res = await get("/v1/me", me.token);
    expect(res.status).toBe(200);
    expect(meResponseSchema.parse(res.body)).toEqual({
      account: { id: me.id, email: me.email, status: "active" },
      roles: [
        { role: "courier", status: "pending" },
        { role: "customer", status: "approved" },
      ],
      // Cuenta sin consentimientos: debe aceptar los borradores vigentes de la migración 0003.
      consents: {
        marketing: false,
        pendingAcceptances: [
          { id: "019ae4a0-0000-7000-8000-000000000002", kind: "privacy_policy" },
          { id: "019ae4a0-0000-7000-8000-000000000001", kind: "terms" },
        ],
      },
    });
  });

  it.each([
    ["sin token", async () => undefined],
    ["token desconocido", async () => "fake-desconocido"],
    ["cuenta inexistente", async () => fake.issue(randomUUID())],
    ["cuenta eliminada", async () => (await account("deleted", [["customer", "approved"]])).token],
  ])("%s → el mismo 401 problem+json", async (_label, token) => {
    const res = await get("/v1/me", await token());
    expect(res.status).toBe(401);
    expect(res.headers["content-type"]).toMatch(/^application\/problem\+json/);
    expect(res.body).toMatchObject({ code: "UNAUTHORIZED" });
    expect(res.body).not.toHaveProperty("detail");
  });

  it("un header Authorization sin Bearer → 401", async () => {
    const me = await account("active");
    const res = await request(app.getHttpServer()).get("/v1/me").set("Authorization", me.token);
    expect(res.status).toBe(401);
  });

  it("ruta con @RequireRoles('admin') → 403 a un cliente, 200 a un admin aprobado", async () => {
    const customer = await account("active", [["customer", "approved"]]);
    const pendingAdmin = await account("active", [["admin", "pending"]]);
    const admin = await account("active", [["admin", "approved"]]);
    expect((await get("/v1/admin-probe", customer.token)).status).toBe(403);
    expect((await get("/v1/admin-probe", pendingAdmin.token)).status).toBe(403);
    expect((await get("/v1/admin-probe", admin.token)).status).toBe(200);
    expect((await get("/v1/admin-probe")).status).toBe(401);
  });

  it("health sigue público, con o sin token", async () => {
    expect((await get("/v1/health")).status).toBe(200);
    expect((await get("/v1/health", "fake-desconocido")).status).toBe(200);
  });

  it("proveedor de identidad caído → 503 en rutas protegidas, las públicas siguen", async () => {
    const me = await account("active");
    providerDown = true;
    try {
      const res = await get("/v1/me", me.token);
      expect(res.status).toBe(503);
      expect(res.body).toMatchObject({ code: "AUTH_PROVIDER_UNAVAILABLE" });
      expect((await get("/v1/health", me.token)).status).toBe(200);
    } finally {
      providerDown = false;
    }
  });
});
