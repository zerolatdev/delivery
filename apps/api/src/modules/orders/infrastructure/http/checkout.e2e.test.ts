import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { addressResponseSchema, checkoutQuoteResponseSchema, merchantStoreResponseSchema } from "@delivery/shared";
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
const zumba = { lat: -4.8686, lng: -79.1325 };
const always = [0, 1, 2, 3, 4, 5, 6].flatMap((weekday) => [
  { weekday, opensAt: "00:00", closesAt: "12:00" },
  { weekday, opensAt: "12:00", closesAt: "00:00" },
]);

describe("POST /v1/checkout/quote", () => {
  let app: INestApplication;
  let db: Db;
  let closeDb: () => Promise<void>;
  const tokens = new FakeAccessTokenVerifier();
  const http = () => request(app.getHttpServer());

  async function account(role: "customer" | "merchant") {
    const id = uuidv7();
    await db.insert(accounts).values({ id, email: `${id}@example.com`, status: "active" });
    await db.insert(accountRoles).values({ accountId: id, role, status: "approved" });
    return { Authorization: `Bearer ${tokens.issue(id)}` };
  }

  const ids = { store: "", address: "", pollo: uuidv7(), size: uuidv7(), half: uuidv7(), whole: uuidv7() };
  let customer: Record<string, string>;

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

    const merchant = await account("merchant");
    const profile = { name: "Asadero", description: null, location: zumba, prepTimeMinutes: 20, minimumOrderCents: null };
    ids.store = merchantStoreResponseSchema.parse((await http().put("/v1/merchant/store").set(merchant).send(profile)).body).store.id;
    await http().put("/v1/merchant/store/schedule").set(merchant).send({ slots: always });
    await http().post("/v1/merchant/store/publish").set(merchant);
    const category = uuidv7();
    await http().put(`/v1/merchant/categories/${category}`).set(merchant).send({ name: "Platos", sortOrder: 0, visible: true });
    const options = [
      { id: ids.half, name: "Medio", priceDeltaCents: 0, available: true },
      { id: ids.whole, name: "Entero", priceDeltaCents: 400, available: true },
    ];
    const pollo = {
      categoryId: category,
      name: "Pollo asado",
      description: null,
      priceCents: 500,
      attributes: {},
      sortOrder: 0,
      optionGroups: [{ id: ids.size, name: "Tamaño", minSelect: 1, maxSelect: 1, options }],
    };
    expect((await http().put(`/v1/merchant/products/${ids.pollo}`).set(merchant).send(pollo)).status).toBe(204);

    customer = await account("customer");
    const address = { label: "Casa", location: zumba, reference: "Frente al parque central" };
    const created = await http().post("/v1/me/addresses").set(customer).set("Idempotency-Key", uuidv7()).send(address);
    ids.address = addressResponseSchema.parse(created.body).address.id;
  });
  afterAll(async () => {
    await app.close();
    await closeDb();
  });

  const quote = (lines: unknown[], auth = customer, over: object = {}) =>
    http().post("/v1/checkout/quote").set(auth).send({ storeId: ids.store, addressId: ids.address, lines, ...over });

  it("cotiza con precios vigentes y tarifa de envío", async () => {
    const res = await quote([{ productId: ids.pollo, quantity: 2, optionIds: [ids.whole] }]);
    expect(res.status).toBe(200);
    const body = checkoutQuoteResponseSchema.parse(res.body);
    expect(body.issues).toEqual([]);
    expect(body.lines[0]).toMatchObject({ name: "Pollo asado", lineTotal: { cents: 1800 }, options: [{ name: "Entero" }] });
    expect(body.pricing?.subtotal.cents).toBe(1800);
    expect(body.pricing?.total.cents).toBe(1800 + (body.pricing?.deliveryFee.cents ?? 0));
  });

  it("devuelve los problemas del carrito como datos, no como error", async () => {
    const res = await quote([{ productId: ids.pollo, quantity: 1, optionIds: [] }]);
    const body = checkoutQuoteResponseSchema.parse(res.body);
    expect([res.status, body.pricing, body.issues.map((i) => [i.lineIndex, i.code])]).toEqual([
      200,
      null,
      [[0, "INVALID_OPTION_SELECTION"]],
    ]);
  });

  it("404 con una dirección de otro cliente", async () => {
    const res = await quote([{ productId: ids.pollo, quantity: 1, optionIds: [ids.half] }], await account("customer"));
    expect([res.status, res.body.code]).toEqual([404, "NOT_FOUND"]);
  });

  it("400 con un carrito vacío y 403 para un comercio", async () => {
    expect((await quote([])).status).toBe(400);
    expect((await quote([], await account("merchant"))).status).toBe(403);
  });
});
