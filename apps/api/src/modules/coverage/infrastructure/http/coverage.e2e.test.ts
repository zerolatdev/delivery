import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { deliveryQuoteResponseSchema, serviceAreasResponseSchema } from "@delivery/shared";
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

const env = loadEnv({
  DATABASE_URL: "postgresql://u:p@localhost:5432/postgres",
  SUPABASE_URL: "https://abc.supabase.co",
  SUPABASE_SECRET_KEY: "sb_secret_x",
  LOG_LEVEL: "silent",
});

// Dentro de la semilla provisional de Zumba (0009).
const park = { lat: -4.8686, lng: -79.1325 };
const nearby = { lat: -4.8636, lng: -79.1325 };
const loja = { lat: -3.9931, lng: -79.2042 };

describe("/v1/coverage", () => {
  let app: INestApplication;
  let db: Db;
  let closeDb: () => Promise<void>;
  let token: string;
  const tokens = new FakeAccessTokenVerifier();

  const quote = (body: object, auth = true) => {
    const req = request(app.getHttpServer()).post("/v1/coverage/quote").send(body);
    return auth ? req.set("Authorization", `Bearer ${token}`) : req;
  };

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
    const id = uuidv7();
    await db.insert(accounts).values({ id, email: `${id}@example.com`, status: "active" });
    await db.insert(accountRoles).values({ accountId: id, role: "customer", status: "approved" });
    token = tokens.issue(id);
  });
  afterAll(async () => {
    await app.close();
    await closeDb();
  });

  it("GET service-areas es público y devuelve GeoJSON con longitud primero", async () => {
    const res = await request(app.getHttpServer()).get("/v1/coverage/service-areas");
    expect(res.status).toBe(200);
    const [zumba] = serviceAreasResponseSchema.parse(res.body).areas;
    expect(zumba?.name).toBe("Zumba (provisional)");
    expect(zumba?.boundary.coordinates[0]?.[0]).toEqual([-79.1445, -4.8806]);
  });

  it("POST quote cotiza dentro de Zumba", async () => {
    const res = await quote({ pickup: park, dropoff: nearby });
    expect(res.status).toBe(200);
    const body = deliveryQuoteResponseSchema.parse(res.body);
    expect(body.feeCents).toBe(150);
    expect(body.distanceMeters).toBe(751); // 555,98 m en línea recta × 1,35
  });

  it("POST quote con destino fuera devuelve 422 OUTSIDE_SERVICE_AREA", async () => {
    const res = await quote({ pickup: park, dropoff: loja });
    expect(res.status).toBe(422);
    expect(res.body.code).toBe("OUTSIDE_SERVICE_AREA");
  });

  it("POST quote con coordenadas fuera de rango devuelve 400", async () => {
    const res = await quote({ pickup: park, dropoff: { lat: 95, lng: 0 } });
    expect(res.status).toBe(400);
  });

  it("POST quote sin sesión devuelve 401", async () => {
    expect((await quote({ pickup: park, dropoff: nearby }, false)).status).toBe(401);
  });
});
