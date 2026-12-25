import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { merchantStoreResponseSchema, storeListResponseSchema, storeMenuResponseSchema } from "@delivery/shared";
import request from "supertest";
import { v7 as uuidv7 } from "uuid";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { FakeAccessTokenVerifier } from "../../../../../test/fakes/fake-access-token-verifier.js";
import { createTestDb } from "../../../../../test/test-db.js";
import { AppModule } from "../../../../app.module.js";
import { loadEnv } from "../../../../platform/config/env.js";
import { ENV } from "../../../../platform/config/index.js";
import { DB, type Db } from "../../../../platform/db/index.js";
import { ACCESS_TOKEN_VERIFIER } from "../../../identity/domain/ports/access-token-verifier.js";
import { accountRoles, accounts } from "../../../identity/infrastructure/persistence/identity.schema.js";
import { MENU_REPOSITORY, type MenuRepository } from "../../domain/ports/menu.repository.js";

const env = loadEnv({
  DATABASE_URL: "postgresql://u:p@localhost:5432/postgres",
  SUPABASE_URL: "https://abc.supabase.co",
  SUPABASE_SECRET_KEY: "sb_secret_x",
  LOG_LEVEL: "silent",
});

// Dentro y fuera de la semilla provisional de Zumba (0009).
const zumba = { lat: -4.8686, lng: -79.1325 };
const loja = { lat: -3.9931, lng: -79.2042 };
/** Abierto siempre: dos franjas contiguas por día (la segunda cierra a medianoche). */
const always = [0, 1, 2, 3, 4, 5, 6].flatMap((weekday) => [
  { weekday, opensAt: "00:00", closesAt: "12:00" },
  { weekday, opensAt: "12:00", closesAt: "00:00" },
]);

describe("/v1/stores (público)", () => {
  let app: INestApplication;
  let db: Db;
  let closeDb: () => Promise<void>;
  const tokens = new FakeAccessTokenVerifier();
  const http = () => request(app.getHttpServer());

  /** Comercio publicado (o en borrador) con una categoría visible y otra oculta. */
  async function store(name: string, { publish = true } = {}) {
    const account = uuidv7();
    await db.insert(accounts).values({ id: account, email: `${account}@example.com`, status: "active" });
    await db.insert(accountRoles).values({ accountId: account, role: "merchant", status: "approved" });
    const auth = { Authorization: `Bearer ${tokens.issue(account)}` };
    const profile = { name, description: null, location: zumba, prepTimeMinutes: 20, minimumOrderCents: null };
    const { id } = merchantStoreResponseSchema.parse((await http().put("/v1/merchant/store").set(auth).send(profile)).body).store;
    await http().put("/v1/merchant/store/schedule").set(auth).send({ slots: always });
    if (publish) expect((await http().post("/v1/merchant/store/publish").set(auth)).status).toBe(200);
    const [visible, hidden] = [uuidv7(), uuidv7()];
    await http().put(`/v1/merchant/categories/${visible}`).set(auth).send({ name: "Platos", sortOrder: 0, visible: true });
    await http().put(`/v1/merchant/categories/${hidden}`).set(auth).send({ name: "Oculta", sortOrder: 1, visible: false });
    const product = { name: "Seco de chivo", description: null, priceCents: 450, attributes: {}, sortOrder: 0, optionGroups: [] };
    for (const categoryId of [visible, hidden]) {
      expect((await http().put(`/v1/merchant/products/${uuidv7()}`).set(auth).send({ ...product, categoryId })).status).toBe(204);
    }
    return { id, auth };
  }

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

  it("lista solo los publicados, abiertos primero, con la tarifa al punto del cliente", async () => {
    const paused = await store("A pausado");
    await http().put("/v1/merchant/store/pause").set(paused.auth).send({ minutes: 30 });
    const open = await store("Z abierto");
    const draft = await store("Borrador", { publish: false });

    const res = await http().get("/v1/stores").query(zumba);
    expect(res.status).toBe(200);
    const stores = storeListResponseSchema.parse(res.body).stores.filter((s) => [paused.id, open.id, draft.id].includes(s.id));
    expect(stores.map((s) => s.id)).toEqual([open.id, paused.id]);
    expect(stores[0]).toMatchObject({ isOpen: true, nextOpensAt: null });
    expect(stores[0]?.deliveryFeeCents).toBeGreaterThan(0);
    expect(stores[1]?.isOpen).toBe(false);
    expect(new Date(stores[1]?.nextOpensAt ?? 0).getTime()).toBeGreaterThan(Date.now());
  });

  it("sin tarifa si el cliente queda fuera de cobertura", async () => {
    const { id } = await store("Lejano");
    const res = await http().get("/v1/stores").query(loja);
    expect(storeListResponseSchema.parse(res.body).stores.find((s) => s.id === id)?.deliveryFeeCents).toBeNull();
  });

  it("exige un punto válido", async () => {
    expect((await http().get("/v1/stores").query({ lat: "abc", lng: 0 })).status).toBe(400);
  });

  it("el menú público omite categorías ocultas", async () => {
    const { id } = await store("Con menú");
    const res = await http().get(`/v1/stores/${id}/menu`);
    expect(res.status).toBe(200);
    const menu = storeMenuResponseSchema.parse(res.body);
    expect(menu.store).toMatchObject({ id, isOpen: true });
    expect(menu.categories.map((c) => [c.name, c.products.length])).toEqual([["Platos", 1]]);
  });

  it("si el menú no cambió responde 304 sin leer los productos", async () => {
    const { id } = await store("Con caché");
    const first = await http().get(`/v1/stores/${id}/menu`);
    const etag = first.headers.etag as string;

    const products = vi.spyOn(app.get<MenuRepository>(MENU_REPOSITORY), "listLiveProducts");
    const again = await http().get(`/v1/stores/${id}/menu`).set("If-None-Match", etag);
    expect([again.status, again.text, products.mock.calls.length]).toEqual([304, "", 0]);
    products.mockRestore();
    expect(first.headers["cache-control"]).toBe("no-cache");
  });

  it("un cambio en el menú, el perfil o la apertura invalida la copia guardada", async () => {
    const { id, auth } = await store("Cambia");
    const menu = (etag = "") => http().get(`/v1/stores/${id}/menu`).set("If-None-Match", etag);
    const profile = { name: "Cambia", description: null, location: zumba, prepTimeMinutes: 45, minimumOrderCents: null };
    const changes = [
      () => http().put(`/v1/merchant/categories/${uuidv7()}`).set(auth).send({ name: "Bebidas", sortOrder: 2, visible: true }),
      () => http().put("/v1/merchant/store").set(auth).send(profile),
      () => http().put("/v1/merchant/store/pause").set(auth).send({ minutes: 30 }),
    ];
    for (const change of changes) {
      const { etag } = (await menu()).headers;
      expect((await menu(etag)).status).toBe(304);
      expect((await change()).status).toBeLessThan(300);
      expect((await menu(etag)).status).toBe(200);
    }
  });

  it("un comercio en borrador o un id inválido responde 404", async () => {
    const { id } = await store("Borrador 2", { publish: false });
    expect((await http().get(`/v1/stores/${id}/menu`)).status).toBe(404);
    expect((await http().get("/v1/stores/no-es-uuid/menu")).status).toBe(404);
  });
});
