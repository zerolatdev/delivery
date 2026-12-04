import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { storeMenuResponseSchema } from "@delivery/shared";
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

const storeProfile = {
  name: "Asadero El Zumbeño",
  description: null,
  location: { lat: -4.8686, lng: -79.1325 },
  prepTimeMinutes: 25,
  minimumOrderCents: null,
};
const product = (categoryId: string) => ({
  categoryId,
  name: "Seco de chivo",
  description: "Con arroz y maduro",
  priceCents: 450,
  attributes: { spicyLevel: 1 },
  sortOrder: 0,
  optionGroups: [
    {
      id: uuidv7(),
      name: "Tamaño",
      minSelect: 1,
      maxSelect: 1,
      options: [
        { id: uuidv7(), name: "Normal", priceDeltaCents: 0, available: true },
        { id: uuidv7(), name: "Grande", priceDeltaCents: 150, available: true },
      ],
    },
  ],
});

describe("/v1/merchant (menú)", () => {
  let app: INestApplication;
  let db: Db;
  let closeDb: () => Promise<void>;
  const tokens = new FakeAccessTokenVerifier();

  async function merchantWithStore() {
    const id = uuidv7();
    await db.insert(accounts).values({ id, email: `${id}@example.com`, status: "active" });
    await db.insert(accountRoles).values({ accountId: id, role: "merchant", status: "approved" });
    const token = tokens.issue(id);
    expect((await call("put", "/store", token, storeProfile)).status).toBe(200);
    const categoryId = uuidv7();
    expect((await call("put", `/categories/${categoryId}`, token, { name: "Platos fuertes", sortOrder: 0, visible: true })).status).toBe(204);
    return { token, categoryId };
  }
  const call = (method: "get" | "put" | "patch" | "delete", path: string, token: string, body?: object) => {
    const req = request(app.getHttpServer())[method](`/v1/merchant${path}`).set("Authorization", `Bearer ${token}`);
    return body ? req.send(body) : req;
  };
  const menu = async (token: string) => storeMenuResponseSchema.parse((await call("get", "/menu", token)).body);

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

  it("crea un producto con opciones; repetir el PUT no lo duplica", async () => {
    const { token, categoryId } = await merchantWithStore();
    const id = uuidv7();
    const body = product(categoryId);
    expect((await call("put", `/products/${id}`, token, body)).status).toBe(204);
    expect((await call("put", `/products/${id}`, token, body)).status).toBe(204);
    const { categories } = await menu(token);
    expect(categories).toHaveLength(1);
    expect(categories[0]?.products).toEqual([
      expect.objectContaining({ id, name: "Seco de chivo", price: { cents: 450, currency: "USD" }, available: true, attributes: { spicyLevel: 1 } }),
    ]);
    expect(categories[0]?.products[0]?.optionGroups[0]?.options[1]).toMatchObject({ name: "Grande", priceDelta: { cents: 150 } });
  });

  it("cada cambio sube la versión del menú; marcar agotado se conserva al editar", async () => {
    const { token, categoryId } = await merchantWithStore();
    const id = uuidv7();
    await call("put", `/products/${id}`, token, product(categoryId));
    const before = (await menu(token)).menuVersion;
    expect((await call("patch", `/products/${id}/availability`, token, { available: false })).status).toBe(204);
    await call("put", `/products/${id}`, token, { ...product(categoryId), priceCents: 500 });
    const after = await menu(token);
    expect(after.menuVersion).toBe(before + 2);
    expect(after.categories[0]?.products[0]).toMatchObject({ available: false, price: { cents: 500 } });
  });

  it("archivar lo saca del menú, es idempotente y no se puede revivir con PUT", async () => {
    const { token, categoryId } = await merchantWithStore();
    const id = uuidv7();
    await call("put", `/products/${id}`, token, product(categoryId));
    expect((await call("delete", `/products/${id}`, token)).status).toBe(204);
    expect((await call("delete", `/products/${id}`, token)).status).toBe(204);
    expect((await menu(token)).categories[0]?.products).toEqual([]);
    const revive = await call("put", `/products/${id}`, token, product(categoryId));
    expect([revive.status, revive.body.code]).toEqual([404, "PRODUCT_NOT_FOUND"]);
  });

  it("rechaza atributos que el rubro no admite y categorías de otro comercio", async () => {
    const mine = await merchantWithStore();
    const other = await merchantWithStore();
    const bad = await call("put", `/products/${uuidv7()}`, mine.token, { ...product(mine.categoryId), attributes: { halal: true } });
    expect([bad.status, bad.body.code]).toEqual([400, "INVALID_PRODUCT"]);
    const foreign = await call("put", `/products/${uuidv7()}`, mine.token, product(other.categoryId));
    expect([foreign.status, foreign.body.code]).toEqual([400, "UNKNOWN_CATEGORY"]);
  });

  it("un comercio no puede tocar productos ni categorías de otro", async () => {
    const mine = await merchantWithStore();
    const other = await merchantWithStore();
    const id = uuidv7();
    await call("put", `/products/${id}`, other.token, product(other.categoryId));
    const res = await call("patch", `/products/${id}/availability`, mine.token, { available: false });
    expect(res.status).toBe(404);
    const cat = await call("put", `/categories/${other.categoryId}`, mine.token, { name: "Robada", sortOrder: 0, visible: true });
    expect(cat.status).toBe(404);
    expect((await menu(other.token)).categories[0]).toMatchObject({ name: "Platos fuertes", products: [{ available: true }] });
  });
});
