import { Writable } from "node:stream";
import { Controller, Get, type INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ConfigModule, ENV } from "../config/config.module.js";
import { loadEnv } from "../config/env.js";
import { PlatformHttpModule } from "../http/index.js";
import { LOG_DESTINATION, LoggerModule, PinoNestLogger } from "./index.js";

@Controller("probe")
class ProbeController {
  @Get()
  ok() {
    return { ok: true };
  }

  @Get("boom")
  boom() {
    throw new Error("fallo interno");
  }
}

const env = loadEnv({
  DATABASE_URL: "postgresql://u:p@localhost:5432/postgres",
  SUPABASE_URL: "https://abc.supabase.co",
  SUPABASE_SECRET_KEY: "sb_secret_x",
});

describe("logs de requests", () => {
  let app: INestApplication;
  let raw: string[] = [];
  const lines = () => raw.map((l) => JSON.parse(l) as Record<string, unknown>);

  beforeAll(async () => {
    const destination = new Writable({
      write(chunk, _enc, done) {
        raw.push(String(chunk));
        done();
      },
    });
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule, LoggerModule, PlatformHttpModule],
      controllers: [ProbeController],
    })
      .overrideProvider(ENV)
      .useValue(env)
      .overrideProvider(LOG_DESTINATION)
      .useValue(destination)
      .compile();
    app = moduleRef.createNestApplication({ bufferLogs: true });
    app.useLogger(app.get(PinoNestLogger));
    app.setGlobalPrefix("v1");
    await app.init();
  });
  afterAll(() => app.close());
  beforeEach(() => {
    raw = [];
  });

  it("registra cada request en JSON con su requestId, sin query ni headers", async () => {
    const res = await request(app.getHttpServer())
      .get("/v1/probe?email=ana@example.com")
      .set("Authorization", "Bearer token-secreto");

    const line = lines().find((l) => l.msg === "request completed");
    expect(line).toMatchObject({
      requestId: res.headers["x-request-id"],
      method: "GET",
      path: "/v1/probe",
      status: 200,
    });
    expect(raw.join("")).not.toMatch(/ana@example\.com|token-secreto/);
  });

  it("el error de un 500 lleva el requestId de la request", async () => {
    const res = await request(app.getHttpServer()).get("/v1/probe/boom");
    const error = lines().find((l) => l.level === 50);
    expect(error).toMatchObject({ requestId: res.body.requestId, context: "ProblemDetailsFilter" });
  });
});
