import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createTestDb } from "../../../../../test/test-db.js";
import { AppModule } from "../../../../app.module.js";
import { loadEnv } from "../../../../platform/config/env.js";
import { ENV } from "../../../../platform/config/index.js";
import { DB, type Db } from "../../../../platform/db/index.js";

const env = loadEnv({
  DATABASE_URL: "postgresql://u:p@localhost:5432/postgres",
  SUPABASE_URL: "https://abc.supabase.co",
  SUPABASE_SECRET_KEY: "sb_secret_x",
  LOG_LEVEL: "silent",
});

// Bodies inválidos a propósito: el límite se aplica antes de validar, así no se llama a Supabase.
describe("límite de pedidos en POST /v1/auth/register", () => {
  let db: Db;
  let closeDb: () => Promise<void>;
  let app: INestApplication;

  const newApp = async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ENV)
      .useValue(env)
      .overrideProvider(DB)
      .useValue(db)
      .compile();
    app = moduleRef.createNestApplication({ logger: false });
    app.setGlobalPrefix("v1");
    await app.init();
  };
  const post = (email: string) => request(app.getHttpServer()).post("/v1/auth/register").send({ email });

  beforeAll(async () => {
    ({ db, close: closeDb } = await createTestDb());
  });
  afterEach(() => app.close());
  afterAll(() => closeDb());

  it("el mismo correo (sin importar mayúsculas) desde la misma IP admite 5 intentos por hora; el 6.º → 429", async () => {
    await newApp();
    for (let i = 0; i < 5; i++) expect((await post(i % 2 ? "ANA@example.com" : " ana@example.com")).status).toBe(400);
    const limited = await post("ana@example.com");
    expect(limited.status).toBe(429);
    expect(limited.headers["content-type"]).toMatch(/^application\/problem\+json/);
    expect(limited.body).toMatchObject({ code: "TOO_MANY_REQUESTS" });
    expect(Number(limited.headers["retry-after-email"])).toBeGreaterThan(0);
  });

  it("una misma IP admite 10 intentos cada 15 minutos aunque cambie el correo", async () => {
    await newApp();
    for (let i = 0; i < 10; i++) expect((await post(`persona${i}@example.com`)).status).toBe(400);
    expect((await post("otra@example.com")).status).toBe(429);
  });

  it("las demás rutas no tienen límite", async () => {
    await newApp();
    for (let i = 0; i < 12; i++) expect((await request(app.getHttpServer()).get("/v1/legal-documents/current")).status).toBe(200);
  });
});
