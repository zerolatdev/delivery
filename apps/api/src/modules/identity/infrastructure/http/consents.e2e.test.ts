import { createHash } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { consentStateSchema, meResponseSchema } from "@delivery/shared";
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
import { legalDocuments } from "../../../legal/schema.js";
import { ACCESS_TOKEN_VERIFIER } from "../../domain/ports/access-token-verifier.js";
import { accounts, consents } from "../persistence/identity.schema.js";

const env = loadEnv({
  DATABASE_URL: "postgresql://u:p@localhost:5432/postgres",
  SUPABASE_URL: "https://abc.supabase.co",
  SUPABASE_SECRET_KEY: "sb_secret_x",
  LOG_LEVEL: "silent",
});
const TERMS = "019ae4a0-0000-7000-8000-000000000001";
const PRIVACY = "019ae4a0-0000-7000-8000-000000000002";

describe("consentimientos de la cuenta autenticada", () => {
  let app: INestApplication;
  let db: Db;
  let closeDb: () => Promise<void>;
  const tokens = new FakeAccessTokenVerifier();

  async function account() {
    const id = uuidv7();
    await db.insert(accounts).values({ id, email: `${id}@example.com`, status: "active" });
    return { id, token: tokens.issue(id) };
  }
  const call = (method: "get" | "put" | "post", path: string, token: string, body?: object) =>
    request(app.getHttpServer())[method](path).set("Authorization", `Bearer ${token}`).send(body);
  const marketingRows = async (accountId: string) =>
    (await db.select().from(consents).where(eq(consents.accountId, accountId))).filter((c) => c.purpose === "marketing").map((c) => c.granted);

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

  it("PUT marketing: dar y retirar deja dos filas; repetir el mismo valor no agrega", async () => {
    const me = await account();
    const put = (granted: boolean) => call("put", "/v1/me/consents/marketing", me.token, { granted, source: "mobile" });
    expect(consentStateSchema.parse((await put(true)).body).marketing).toBe(true);
    expect((await put(true)).status).toBe(200);
    expect((await put(false)).body.marketing).toBe(false);
    expect((await put(false)).body.marketing).toBe(false);
    expect(await marketingRows(me.id)).toEqual([true, false]);
    expect((await call("get", "/v1/me", me.token)).body.consents.marketing).toBe(false);
  });

  it("aceptar las versiones vigentes vacía pendingAcceptances; repetirlo no agrega filas", async () => {
    const me = await account();
    const accept = () => call("post", "/v1/me/legal-acceptances", me.token, { documentIds: [TERMS, PRIVACY], source: "mobile" });
    expect((await accept()).body).toEqual({ marketing: false, pendingAcceptances: [] });
    expect((await accept()).status).toBe(200);
    expect(await db.select().from(consents).where(eq(consents.accountId, me.id))).toHaveLength(2);
  });

  it("una versión nueva de términos queda pendiente en GET /me hasta aceptarla", async () => {
    const me = await account();
    await call("post", "/v1/me/legal-acceptances", me.token, { documentIds: [TERMS, PRIVACY], source: "mobile" });
    const termsV1 = uuidv7();
    const content = "Términos 1.0";
    await db.insert(legalDocuments).values({
      id: termsV1,
      kind: "terms",
      version: "1.0",
      isDraft: false,
      content,
      contentHash: createHash("sha256").update(content).digest("hex"),
      publishedAt: new Date(Date.now() + 60_000),
    });

    const me1 = meResponseSchema.parse((await call("get", "/v1/me", me.token)).body);
    expect(me1.consents.pendingAcceptances).toEqual([{ id: termsV1, kind: "terms" }]);

    const outdated = await call("post", "/v1/me/legal-acceptances", me.token, { documentIds: [TERMS, PRIVACY], source: "mobile" });
    expect(outdated.status).toBe(409);
    expect(outdated.body).toMatchObject({ code: "LEGAL_DOCUMENT_OUTDATED" });

    const accepted = await call("post", "/v1/me/legal-acceptances", me.token, { documentIds: [termsV1, PRIVACY], source: "mobile" });
    expect(accepted.body.pendingAcceptances).toEqual([]);
    const termsRows = (await db.select().from(consents).where(eq(consents.accountId, me.id))).filter((c) => c.purpose === "terms");
    expect(termsRows.map((r) => r.legalDocumentId)).toEqual([TERMS, termsV1]);
  });

  it("body inválido → 400 VALIDATION_FAILED; sin token → 401", async () => {
    const me = await account();
    expect((await call("put", "/v1/me/consents/marketing", me.token, { granted: "si" })).body).toMatchObject({ code: "VALIDATION_FAILED" });
    expect((await request(app.getHttpServer()).put("/v1/me/consents/marketing").send({ granted: true, source: "mobile" })).status).toBe(401);
  });
});
