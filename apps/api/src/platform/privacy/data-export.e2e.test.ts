import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { personalDataExportSchema } from "@delivery/shared";
import request from "supertest";
import { v7 as uuidv7 } from "uuid";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FakeAccessTokenVerifier } from "../../../test/fakes/fake-access-token-verifier.js";
import { createTestDb } from "../../../test/test-db.js";
import { AppModule } from "../../app.module.js";
import { ACCESS_TOKEN_VERIFIER } from "../../modules/identity/domain/ports/access-token-verifier.js";
import { accountRoles, accounts } from "../../modules/identity/infrastructure/persistence/identity.schema.js";
import { customerProfiles } from "../../modules/customers/infrastructure/persistence/customers.schema.js";
import { loadEnv } from "../config/env.js";
import { ENV } from "../config/index.js";
import { DB, type Db } from "../db/index.js";

const env = loadEnv({
  DATABASE_URL: "postgresql://u:p@localhost:5432/postgres",
  SUPABASE_URL: "https://abc.supabase.co",
  SUPABASE_SECRET_KEY: "sb_secret_x",
  LOG_LEVEL: "silent",
});
const TERMS = "019ae4a0-0000-7000-8000-000000000001";
const PRIVACY = "019ae4a0-0000-7000-8000-000000000002";
const home = { label: "Casa", location: { lat: -4.8686, lng: -79.1325 }, reference: "Frente al parque, casa verde" };

describe("GET /v1/me/data-export", () => {
  let app: INestApplication;
  let db: Db;
  let closeDb: () => Promise<void>;
  const tokens = new FakeAccessTokenVerifier();

  const call = (method: "get" | "post", path: string, token: string) =>
    request(app.getHttpServer())[method](path).set("Authorization", `Bearer ${token}`).set("User-Agent", "app/1.0");

  async function customer(name: string) {
    const id = uuidv7();
    await db.insert(accounts).values({ id, email: `${id}@example.com`, status: "active" });
    await db.insert(accountRoles).values({ accountId: id, role: "customer", status: "approved" });
    await db.insert(customerProfiles).values({ accountId: id, fullName: name, phone: "+593991234567" });
    const token = tokens.issue(id);
    await call("post", "/v1/me/legal-acceptances", token).send({ documentIds: [TERMS, PRIVACY], source: "mobile" }).expect(200);
    await call("post", "/v1/me/addresses", token).set("Idempotency-Key", uuidv7()).send(home).expect(201);
    return { id, token };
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
  });
  afterAll(async () => {
    await app.close();
    await closeDb();
  });

  it("sin token → 401", async () => {
    expect((await request(app.getHttpServer()).get("/v1/me/data-export")).status).toBe(401);
  });

  it("trae cuenta, roles, consentimientos con evidencia, perfil y direcciones; nada de otra cuenta", async () => {
    const me = await customer("Ana Pérez");
    const other = await customer("Luis Ortega");

    const res = await call("get", "/v1/me/data-export", me.token);
    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toBe("no-store");
    const body = personalDataExportSchema.parse(res.body);
    expect(body.accountId).toBe(me.id);

    const account = body.sections.account as { id: string; email: string; roles: { role: string }[]; consents: { purpose: string; userAgent: string }[] };
    expect(account).toMatchObject({ id: me.id, email: `${me.id}@example.com`, status: "active" });
    expect(account.roles.map((r) => r.role)).toEqual(["customer"]);
    expect(account.consents.map((c) => c.purpose).sort()).toEqual(["privacy_policy", "terms"]);
    expect(account.consents.every((c) => c.userAgent === "app/1.0")).toBe(true);

    const customerSection = body.sections.customer as { profile: { fullName: string }; addresses: { label: string; location: object }[] };
    expect(customerSection.profile.fullName).toBe("Ana Pérez");
    expect(customerSection.addresses).toEqual([expect.objectContaining({ label: "Casa", location: home.location })]);

    const text = JSON.stringify(res.body);
    expect(text).not.toContain(other.id);
    expect(text).not.toContain("Luis Ortega");
    expect(text).not.toMatch(/idempotency/i); // datos técnicos, no personales
  });

  it("una cuenta sin perfil exporta profile null y sin direcciones", async () => {
    const id = uuidv7();
    await db.insert(accounts).values({ id, email: `${id}@example.com`, status: "active" });
    const body = personalDataExportSchema.parse((await call("get", "/v1/me/data-export", tokens.issue(id))).body);
    expect(body.sections.customer).toEqual({ profile: null, addresses: [] });
  });
});
