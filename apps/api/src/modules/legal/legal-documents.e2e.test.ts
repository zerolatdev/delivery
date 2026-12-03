import { createHash, randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { currentLegalDocumentsResponseSchema, type LegalDocumentKind } from "@delivery/shared";
import { eq, sql } from "drizzle-orm";
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createTestDb } from "../../../test/test-db.js";
import { AppModule } from "../../app.module.js";
import { ENV } from "../../platform/config/index.js";
import { loadEnv } from "../../platform/config/env.js";
import { DB, type Db } from "../../platform/db/index.js";
import { legalDocuments } from "./schema.js";

const envFor = (NODE_ENV: "test" | "production") =>
  loadEnv({
    NODE_ENV,
    DATABASE_URL: "postgresql://u:p@localhost:5432/postgres",
    SUPABASE_URL: "https://abc.supabase.co",
    SUPABASE_SECRET_KEY: "sb_secret_x",
    LOG_LEVEL: "silent",
  });

async function createApp(db: Db, nodeEnv: "test" | "production" = "test"): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(ENV)
    .useValue(envFor(nodeEnv))
    .overrideProvider(DB)
    .useValue(db)
    .compile();
  const app = moduleRef.createNestApplication({ logger: false });
  app.setGlobalPrefix("v1");
  await app.init();
  return app;
}

const sha256 = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");

async function publish(db: Db, kind: LegalDocumentKind, version: string, isDraft = false) {
  const content = `Texto ${kind} ${version} con tildes: protección`;
  await db.insert(legalDocuments).values({
    id: randomUUID(),
    kind,
    version,
    isDraft,
    content,
    contentHash: sha256(content),
    publishedAt: new Date(Date.now() + 60_000),
  });
}

describe("GET /v1/legal-documents/current", () => {
  let app: INestApplication;
  let db: Db;
  let closeDb: () => Promise<void>;

  beforeAll(async () => {
    ({ db, close: closeDb } = await createTestDb());
    app = await createApp(db);
  });
  afterAll(async () => {
    await app.close();
    await closeDb();
  });

  it("sin token devuelve los borradores de términos y privacidad con su hash", async () => {
    const res = await request(app.getHttpServer()).get("/v1/legal-documents/current");
    expect(res.status).toBe(200);
    const { documents } = currentLegalDocumentsResponseSchema.parse(res.body);
    expect(documents.map((d) => [d.kind, d.version, d.isDraft])).toEqual([
      ["privacy_policy", "0-borrador", true],
      ["terms", "0-borrador", true],
    ]);
    for (const doc of documents) expect(doc.contentHash).toBe(sha256(doc.content));
  });

  it("una versión publicada después pasa a ser la vigente de su tipo", async () => {
    await publish(db, "terms", "1.0");
    const res = await request(app.getHttpServer()).get("/v1/legal-documents/current");
    const { documents } = currentLegalDocumentsResponseSchema.parse(res.body);
    expect(documents.map((d) => [d.kind, d.version])).toEqual([
      ["privacy_policy", "0-borrador"],
      ["terms", "1.0"],
    ]);
  });
});

describe("legal_documents es de solo inserción", () => {
  let db: Db;
  let closeDb: () => Promise<void>;

  beforeAll(async () => {
    ({ db, close: closeDb } = await createTestDb());
  });
  afterAll(() => closeDb());

  it("UPDATE falla", async () => {
    await expect(
      db.update(legalDocuments).set({ content: "editado" }).where(eq(legalDocuments.kind, "terms")),
    ).rejects.toThrow();
  });
  it("DELETE falla", async () => {
    await expect(db.delete(legalDocuments)).rejects.toThrow();
  });
  it("TRUNCATE falla", async () => {
    await expect(db.execute(sql`truncate legal.legal_documents`)).rejects.toThrow();
  });
  it("no admite dos veces la misma versión de un tipo", async () => {
    await publish(db, "terms", "2.0");
    await expect(publish(db, "terms", "2.0")).rejects.toThrow();
  });
});

describe("arranque en producción", () => {
  let db: Db;
  let closeDb: () => Promise<void>;
  let app: INestApplication | undefined;

  beforeAll(async () => {
    ({ db, close: closeDb } = await createTestDb());
  });
  afterEach(async () => {
    await app?.close();
    app = undefined;
  });
  afterAll(() => closeDb());

  it("falla si algún documento vigente es borrador", async () => {
    await expect(createApp(db, "production")).rejects.toThrow(/borrador/);
  });

  it("arranca cuando términos y privacidad tienen versión definitiva", async () => {
    await publish(db, "terms", "1.0");
    await publish(db, "privacy_policy", "1.0");
    app = await createApp(db, "production");
    expect((await request(app.getHttpServer()).get("/v1/legal-documents/current")).status).toBe(200);
  });
});
