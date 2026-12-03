import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { addressListResponseSchema, addressResponseSchema } from "@delivery/shared";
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

// Dentro y fuera de la semilla provisional de Zumba (0009).
const home = { label: "Casa", location: { lat: -4.8686, lng: -79.1325 }, reference: "Frente al parque, casa verde" };
const inLoja = { ...home, location: { lat: -3.9931, lng: -79.2042 } };

describe("GET y POST /v1/me/addresses", () => {
  let app: INestApplication;
  let db: Db;
  let closeDb: () => Promise<void>;
  const tokens = new FakeAccessTokenVerifier();

  async function customer() {
    const id = uuidv7();
    await db.insert(accounts).values({ id, email: `${id}@example.com`, status: "active" });
    await db.insert(accountRoles).values({ accountId: id, role: "customer", status: "approved" });
    return tokens.issue(id);
  }
  const post = (token: string, body: object, key: string | null = uuidv7()) => {
    const req = request(app.getHttpServer()).post("/v1/me/addresses").set("Authorization", `Bearer ${token}`);
    return (key ? req.set("Idempotency-Key", key) : req).send(body);
  };
  const list = async (token: string) => {
    const res = await request(app.getHttpServer()).get("/v1/me/addresses").set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    return addressListResponseSchema.parse(res.body).addresses;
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
  });
  afterAll(async () => {
    await app.close();
    await closeDb();
  });

  it("crea la primera dirección como predeterminada y la lista", async () => {
    const token = await customer();
    const res = await post(token, home);
    expect(res.status).toBe(201);
    const { address } = addressResponseSchema.parse(res.body);
    expect(address).toMatchObject({ label: "Casa", isDefault: true, inServiceArea: true, street: null });
    expect(await list(token)).toEqual([address]);
  });

  it("un reintento con la misma Idempotency-Key devuelve la misma dirección sin duplicarla", async () => {
    const token = await customer();
    const key = uuidv7();
    const first = await post(token, home, key);
    const retry = await post(token, home, key);
    expect(retry.status).toBe(201);
    expect(retry.body.address.id).toBe(first.body.address.id);
    expect(await list(token)).toHaveLength(1);
  });

  it("la misma Idempotency-Key con otro cuerpo responde 422 IDEMPOTENCY_KEY_REUSED", async () => {
    const token = await customer();
    const key = uuidv7();
    await post(token, home, key);
    const res = await post(token, { ...home, label: "Trabajo" }, key);
    expect(res.status).toBe(422);
    expect(res.body.code).toBe("IDEMPOTENCY_KEY_REUSED");
    expect(await list(token)).toHaveLength(1);
  });

  it("rechaza un pin fuera de Zumba con 422 OUTSIDE_SERVICE_AREA", async () => {
    const res = await post(await customer(), inLoja);
    expect(res.status).toBe(422);
    expect(res.body.code).toBe("OUTSIDE_SERVICE_AREA");
  });

  it("no admite más de 10 direcciones", async () => {
    const token = await customer();
    for (let i = 0; i < 10; i++) expect((await post(token, home)).status).toBe(201);
    const res = await post(token, home);
    expect(res.status).toBe(422);
    expect(res.body.code).toBe("ADDRESS_LIMIT_REACHED");
  });

  it.each([
    ["sin Idempotency-Key", home, null],
    ["con referencia vacía", { ...home, reference: " " }, uuidv7()],
  ])("responde 400 %s", async (_, body, key) => {
    const res = await post(await customer(), body, key);
    expect(res.status).toBe(400);
    expect(res.body.code).toBe("VALIDATION_FAILED");
  });

  it("cada cliente ve solo sus direcciones", async () => {
    const mine = await customer();
    await post(mine, home);
    expect(await list(await customer())).toEqual([]);
  });

  it("sin sesión responde 401", async () => {
    expect((await request(app.getHttpServer()).get("/v1/me/addresses")).status).toBe(401);
  });
});
