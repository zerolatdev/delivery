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

describe("/v1/me/addresses", () => {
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

  const send = (method: "patch" | "put" | "delete", token: string, path: string, body?: object) => {
    const req = request(app.getHttpServer())[method](`/v1/me/addresses/${path}`).set("Authorization", `Bearer ${token}`);
    return body ? req.send(body) : req;
  };
  const create = async (token: string, label = "Casa") => (await post(token, { ...home, label })).body.address as { id: string };
  const defaults = async (token: string) => (await list(token)).filter((a) => a.isDefault).map((a) => a.id);

  it("PATCH cambia solo lo enviado y null borra un opcional", async () => {
    const token = await customer();
    const { id } = await create(token);
    await send("patch", token, id, { street: "Calle Sucre" });
    const res = await send("patch", token, id, { label: "Trabajo", street: null });
    expect(res.status).toBe(200);
    expect(addressResponseSchema.parse(res.body).address).toMatchObject({ label: "Trabajo", street: null, reference: home.reference });
  });

  it("PATCH que mueve el pin fuera de Zumba responde 422 y no cambia nada", async () => {
    const token = await customer();
    const { id } = await create(token);
    expect((await send("patch", token, id, { location: inLoja.location })).body.code).toBe("OUTSIDE_SERVICE_AREA");
    expect((await list(token))[0]?.location).toEqual(home.location);
  });

  it.each(["ajena", "mal formada"])("PATCH y PUT sobre una dirección %s responden 404", async (kind) => {
    const id = kind === "ajena" ? (await create(await customer())).id : "123";
    const token = await customer();
    expect((await send("patch", token, id, { label: "X" })).status).toBe(404);
    expect((await send("put", token, `${id}/default`)).status).toBe(404);
  });

  it("PUT default deja una sola predeterminada y repetirlo responde igual", async () => {
    const token = await customer();
    await create(token, "Casa");
    const { id } = await create(token, "Trabajo");
    expect((await send("put", token, `${id}/default`)).status).toBe(204);
    expect((await send("put", token, `${id}/default`)).status).toBe(204);
    expect(await defaults(token)).toEqual([id]);
  });

  it("DELETE de la predeterminada la pasa a la más reciente; repetirlo también responde 204", async () => {
    const token = await customer();
    const first = await create(token, "Casa");
    await create(token, "Trabajo");
    const newest = await create(token, "Mamá");
    expect((await send("delete", token, first.id)).status).toBe(204);
    expect((await send("delete", token, first.id)).status).toBe(204);
    expect(await defaults(token)).toEqual([newest.id]);
    expect(await list(token)).toHaveLength(2);
  });

  it("DELETE de una dirección ajena responde 204 sin tocarla", async () => {
    const owner = await customer();
    const { id } = await create(owner);
    expect((await send("delete", await customer(), id)).status).toBe(204);
    expect(await list(owner)).toHaveLength(1);
  });

  it("sin sesión responde 401", async () => {
    expect((await request(app.getHttpServer()).get("/v1/me/addresses")).status).toBe(401);
  });
});
