import { Controller, Get, type INestApplication, UnauthorizedException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { problemDetailsSchema } from "@delivery/shared";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { domainError, err } from "../../shared-kernel/index.js";
import { PlatformHttpModule } from "./platform-http.module.js";
import { unwrapOrThrow } from "./result-http.js";

@Controller("probe")
class ProbeController {
  @Get("domain")
  domain() {
    return unwrapOrThrow(err(domainError("rule_violation", "OUTSIDE_SERVICE_AREA", "Fuera de la zona")));
  }

  @Get("unauthorized")
  unauthorized() {
    throw new UnauthorizedException("token vencido");
  }

  @Get("boom")
  boom() {
    throw new Error("relation \"identity.accounts\" does not exist");
  }
}

describe("respuestas de error problem+json", () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [PlatformHttpModule],
      controllers: [ProbeController],
    }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    app.setGlobalPrefix("v1");
    await app.init();
  });
  afterAll(() => app.close());

  const get = (path: string) => request(app.getHttpServer()).get(path);

  function expectProblem(res: request.Response, status: number, code: string) {
    expect(res.status).toBe(status);
    expect(res.headers["content-type"]).toMatch(/^application\/problem\+json/);
    expect(problemDetailsSchema.parse(res.body)).toMatchObject({ status, code });
    expect(res.body.requestId).toBe(res.headers["x-request-id"]);
  }

  it("error de dominio → status del kind, code y detail", async () => {
    const res = await get("/v1/probe/domain");
    expectProblem(res, 422, "OUTSIDE_SERVICE_AREA");
    expect(res.body.detail).toBe("Fuera de la zona");
  });

  it("ruta inexistente → 404 NOT_FOUND", async () => {
    expectProblem(await get("/v1/no-existe"), 404, "NOT_FOUND");
  });

  it("HttpException de Nest → código genérico por status", async () => {
    expectProblem(await get("/v1/probe/unauthorized"), 401, "UNAUTHORIZED");
  });

  it("excepción inesperada → 500 sin detalles internos", async () => {
    const res = await get("/v1/probe/boom");
    expectProblem(res, 500, "INTERNAL_ERROR");
    expect(JSON.stringify(res.body)).not.toContain("identity.accounts");
  });

  it("reutiliza un X-Request-Id válido del cliente", async () => {
    const res = await get("/v1/no-existe").set("X-Request-Id", "app-1234-abcd");
    expect(res.body.requestId).toBe("app-1234-abcd");
  });

  it("reemplaza un X-Request-Id inválido", async () => {
    const res = await get("/v1/no-existe").set("X-Request-Id", "<script>");
    expect(res.body.requestId).toMatch(/^[0-9a-f-]{36}$/);
  });
});
