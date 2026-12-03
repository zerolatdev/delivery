import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { problemDetailsSchema, registerCustomerResponseSchema } from "@delivery/shared";
import { eq } from "drizzle-orm";
import request from "supertest";
import { v7 as uuidv7 } from "uuid";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FakeAuthProvider } from "../../../../../test/fakes/fake-auth-provider.js";
import { createTestDb } from "../../../../../test/test-db.js";
import { AppModule } from "../../../../app.module.js";
import { loadEnv } from "../../../../platform/config/env.js";
import { ENV } from "../../../../platform/config/index.js";
import { DB, type Db } from "../../../../platform/db/index.js";
import { AUTH_PROVIDER } from "../../../identity/domain/ports/auth-provider.js";
import { accounts } from "../../../identity/infrastructure/persistence/identity.schema.js";
import { customerProfiles } from "../persistence/customers.schema.js";

const env = loadEnv({
  DATABASE_URL: "postgresql://u:p@localhost:5432/postgres",
  SUPABASE_URL: "https://abc.supabase.co",
  SUPABASE_SECRET_KEY: "sb_secret_x",
  LOG_LEVEL: "silent",
});
// Borradores publicados por la migración 0003.
const CURRENT_DOCS = ["019ae4a0-0000-7000-8000-000000000001", "019ae4a0-0000-7000-8000-000000000002"];

describe("POST /v1/auth/register", () => {
  let app: INestApplication;
  let db: Db;
  let closeDb: () => Promise<void>;
  const auth = new FakeAuthProvider();

  const body = (overrides: Record<string, unknown> = {}) => ({
    email: `ana-${uuidv7()}@example.com`,
    password: "Clave-Segura-2026",
    fullName: "Ana Pérez",
    phone: "099 123 4567",
    acceptedDocumentIds: CURRENT_DOCS,
    marketingOptIn: false,
    source: "mobile",
    ...overrides,
  });
  const post = (payload: object) => request(app.getHttpServer()).post("/v1/auth/register").send(payload);
  const profileOf = async (email: string) => {
    const [account] = await db.select().from(accounts).where(eq(accounts.email, email));
    if (!account) return undefined;
    const [profile] = await db.select().from(customerProfiles).where(eq(customerProfiles.accountId, account.id));
    return { account, profile };
  };

  beforeAll(async () => {
    ({ db, close: closeDb } = await createTestDb());
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ENV)
      .useValue(env)
      .overrideProvider(DB)
      .useValue(db)
      .overrideProvider(AUTH_PROVIDER)
      .useValue(auth)
      .compile();
    app = moduleRef.createNestApplication({ logger: false });
    app.setGlobalPrefix("v1");
    await app.init();
  });
  afterAll(async () => {
    await app.close();
    await closeDb();
  });

  it("sin token: 202 check_email, cuenta activa y perfil con teléfono en E.164", async () => {
    const payload = body();
    const res = await post(payload);
    expect(res.status).toBe(202);
    expect(registerCustomerResponseSchema.parse(res.body)).toEqual({ status: "check_email" });
    expect(await profileOf(payload.email)).toMatchObject({
      account: { status: "active" },
      profile: { fullName: "Ana Pérez", phone: "+593991234567" },
    });
  });

  it("reintento y correo existente: el mismo 202, sin duplicar ni tocar el perfil", async () => {
    const payload = body();
    await post(payload);
    const again = await post({ ...payload, fullName: "Otra Persona", phone: "0987654321" });
    expect(again.status).toBe(202);
    expect(again.body).toEqual({ status: "check_email" });
    expect((await profileOf(payload.email))?.profile).toMatchObject({ fullName: "Ana Pérez" });
    expect(await db.select().from(accounts).where(eq(accounts.email, payload.email))).toHaveLength(1);
  });

  it("proveedor caído → 503 y el reintento completa cuenta y perfil", async () => {
    const payload = body();
    auth.down = true;
    const failed = await post(payload);
    auth.down = false;
    expect(failed.status).toBe(503);
    expect(failed.body).toMatchObject({ code: "AUTH_PROVIDER_UNAVAILABLE" });
    expect((await profileOf(payload.email))?.profile).toBeUndefined();

    expect((await post(payload)).status).toBe(202);
    expect(await profileOf(payload.email)).toMatchObject({ account: { status: "active" }, profile: { fullName: "Ana Pérez" } });
  });

  it("teléfono fijo → 400 INVALID_PHONE sin crear la cuenta", async () => {
    const payload = body({ phone: "+593 7 234 5678" });
    const res = await post(payload);
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ code: "INVALID_PHONE" });
    expect(await profileOf(payload.email)).toBeUndefined();
  });

  it("documentos que no son los vigentes → 409 LEGAL_DOCUMENT_OUTDATED", async () => {
    const res = await post(body({ acceptedDocumentIds: [CURRENT_DOCS[0]] }));
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ code: "LEGAL_DOCUMENT_OUTDATED" });
  });

  it("body inválido → 400 VALIDATION_FAILED con los campos, nunca los valores", async () => {
    const res = await post(body({ password: "corta", marketingOptIn: "si" }));
    expect(res.status).toBe(400);
    const problem = problemDetailsSchema.parse(res.body);
    expect(problem.code).toBe("VALIDATION_FAILED");
    expect(problem.detail).toContain("password");
    expect(problem.detail).toContain("marketingOptIn");
    expect(JSON.stringify(res.body)).not.toContain("corta");
  });
});
