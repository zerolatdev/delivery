import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import {
  addressResponseSchema,
  checkoutQuoteResponseSchema,
  merchantStoreResponseSchema,
  MERCHANT_INBOX_STATUSES,
  merchantInboxResponseSchema,
  orderListResponseSchema,
  orderResponseSchema,
} from "@delivery/shared";
import request from "supertest";
import { v7 as uuidv7 } from "uuid";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FakeAccessTokenVerifier } from "../../../../../test/fakes/fake-access-token-verifier.js";
import { createTestDb } from "../../../../../test/test-db.js";
import { AppModule } from "../../../../app.module.js";
import { loadEnv } from "../../../../platform/config/env.js";
import { ENV } from "../../../../platform/config/index.js";
import { DB, type Db } from "../../../../platform/db/index.js";
import { outboxEvents } from "../../../../platform/outbox/outbox.schema.js";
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

describe("checkout y pedidos del cliente", () => {
  let app: INestApplication;
  let db: Db;
  let closeDb: () => Promise<void>;
  const tokens = new FakeAccessTokenVerifier();
  const http = () => request(app.getHttpServer());

  async function account(role: "customer" | "merchant" | "admin") {
    const id = uuidv7();
    await db.insert(accounts).values({ id, email: `${id}@example.com`, status: "active" });
    await db.insert(accountRoles).values({ accountId: id, role, status: "approved" });
    return { Authorization: `Bearer ${tokens.issue(id)}` };
  }

  const ids = { store: "", address: "", pollo: uuidv7(), size: uuidv7(), half: uuidv7(), whole: uuidv7() };
  let customer: Record<string, string>;
  let merchant: Record<string, string>;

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

    merchant = await account("merchant");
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

  describe("POST /v1/orders", () => {
    const line = () => ({ productId: ids.pollo, quantity: 1, optionIds: [ids.half] });
    async function placeBody() {
      const quoted = checkoutQuoteResponseSchema.parse((await quote([line()])).body);
      return { storeId: ids.store, addressId: ids.address, lines: [line()], paymentMethod: "cash", expectedTotal: quoted.pricing!.total };
    }
    const place = (body: object, key = uuidv7(), auth = customer) =>
      http().post("/v1/orders").set(auth).set("Idempotency-Key", key).send(body);

    it("crea el pedido (201) y el reintento con la misma clave devuelve el mismo (200)", async () => {
      const body = await placeBody();
      const key = uuidv7();
      const first = await place(body, key);
      expect(first.status).toBe(201);
      const { order } = orderResponseSchema.parse(first.body);
      expect(order).toMatchObject({ status: "PLACED", storeName: "Asadero", allowedActions: ["cancel"] });
      expect(order.timeline.map((e) => e.type)).toEqual(["place"]);

      const retry = await place(body, key);
      expect([retry.status, retry.body.order.id]).toEqual([200, order.id]);
      const outbox = await db.select({ type: outboxEvents.type }).from(outboxEvents).where(eq(outboxEvents.aggregateId, order.id));
      expect(outbox.map((e) => e.type)).toEqual(["orders.placed"]);
    });

    it("dos envíos simultáneos con la misma clave crean un solo pedido", async () => {
      const body = await placeBody();
      const key = uuidv7();
      const [a, b] = await Promise.all([place(body, key), place(body, key)]);
      expect([a.status, b.status].sort()).toEqual([200, 201]);
      expect(a.body.order.id).toBe(b.body.order.id);
    });

    it("la misma clave con otro pedido es un error", async () => {
      const body = await placeBody();
      const key = uuidv7();
      await place(body, key);
      const res = await place({ ...body, customerNote: "Otro" }, key);
      expect([res.status, res.body.code]).toEqual([422, "IDEMPOTENCY_KEY_REUSED"]);
    });

    it("PRICE_CHANGED si el total no es el que vio el cliente", async () => {
      const body = await placeBody();
      const res = await place({ ...body, expectedTotal: { cents: body.expectedTotal.cents - 1, currency: "USD" } });
      expect([res.status, res.body.code]).toEqual([409, "PRICE_CHANGED"]);
    });

    it("CHECKOUT_INVALID con un carrito con problemas y 400 sin Idempotency-Key", async () => {
      const body = { ...(await placeBody()), lines: [{ productId: ids.pollo, quantity: 1, optionIds: [] }] };
      const res = await place(body);
      expect([res.status, res.body.code]).toEqual([422, "CHECKOUT_INVALID"]);
      const valid = await placeBody();
      expect((await http().post("/v1/orders").set(customer).send(valid)).status).toBe(400);
    });

    it("GET /v1/orders/:id: el dueño lo ve; otro cliente recibe 404", async () => {
      const { order } = orderResponseSchema.parse((await place(await placeBody())).body);
      const mine = await http().get(`/v1/orders/${order.id}`).set(customer);
      expect([mine.status, mine.body.order.id]).toEqual([200, order.id]);
      expect((await http().get(`/v1/orders/${order.id}`).set(await account("customer"))).status).toBe(404);
      expect((await http().get("/v1/orders/no-es-uuid").set(customer)).status).toBe(404);
    });
  });

  describe("acciones del comercio", () => {
    async function placed(): Promise<string> {
      const line = { productId: ids.pollo, quantity: 1, optionIds: [ids.half] };
      const quoted = checkoutQuoteResponseSchema.parse((await quote([line])).body);
      const body = { storeId: ids.store, addressId: ids.address, lines: [line], paymentMethod: "cash", expectedTotal: quoted.pricing!.total };
      return orderResponseSchema.parse((await http().post("/v1/orders").set(customer).set("Idempotency-Key", uuidv7()).send(body)).body).order.id;
    }
    const act = (id: string, action: string, body: object = {}, auth = merchant, key?: string) => {
      const req = http().post(`/v1/merchant/orders/${id}/${action}`).set(auth);
      return (key ? req.set("Idempotency-Key", key) : req).send(body);
    };

    it("acepta y marca listo; la línea de tiempo y las acciones cambian", async () => {
      const id = await placed();
      const detail = orderResponseSchema.parse((await http().get(`/v1/merchant/orders/${id}`).set(merchant)).body).order;
      expect(detail.allowedActions).toEqual(["accept", "reject"]);

      const accepted = await act(id, "accept", { prepMinutes: 20 });
      expect(accepted.status).toBe(200);
      expect(orderResponseSchema.parse(accepted.body).order).toMatchObject({ status: "ACCEPTED", allowedActions: ["mark_ready", "merchant_cancel"] });

      const ready = orderResponseSchema.parse((await act(id, "ready")).body).order;
      expect([ready.status, ready.timeline.map((e) => e.type)]).toEqual([
        "READY_FOR_PICKUP",
        ["place", "merchant.accept", "merchant.mark_ready"],
      ]);
      const customerView = orderResponseSchema.parse((await http().get(`/v1/orders/${id}`).set(customer)).body).order;
      expect([customerView.status, customerView.allowedActions]).toEqual(["READY_FOR_PICKUP", []]);
    });

    it("el reintento con la misma clave responde igual; sin clave choca con la tabla (409)", async () => {
      const id = await placed();
      const key = uuidv7();
      expect((await act(id, "accept", { prepMinutes: 20 }, merchant, key)).status).toBe(200);
      const retry = await act(id, "accept", { prepMinutes: 20 }, merchant, key);
      expect([retry.status, retry.body.order.timeline.length]).toEqual([200, 2]);
      const again = await act(id, "accept", { prepMinutes: 20 });
      expect([again.status, again.body.code]).toEqual([409, "ORDER_TRANSITION_NOT_ALLOWED"]);
    });

    it("rechazar cierra el pedido; después cualquier acción es ORDER_CLOSED", async () => {
      const id = await placed();
      const rejected = await act(id, "reject", { reasonCode: "TOO_BUSY" });
      expect(rejected.body.order).toMatchObject({ status: "REJECTED", allowedActions: [] });
      expect((await act(id, "accept", { prepMinutes: 20 })).body.code).toBe("ORDER_CLOSED");
    });

    it("cancelar después de aceptar exige un motivo del comercio", async () => {
      const id = await placed();
      await act(id, "accept", { prepMinutes: 20 });
      expect((await act(id, "cancel", { reasonCode: "CHANGED_MIND" })).status).toBe(400);
      expect((await act(id, "cancel", { reasonCode: "OUT_OF_STOCK" })).body.order.status).toBe("CANCELLED");
    });

    it("otro comercio no ve ni toca el pedido (404) y un cliente recibe 403", async () => {
      const id = await placed();
      const other = await account("merchant");
      expect((await http().get(`/v1/merchant/orders/${id}`).set(other)).status).toBe(404);
      expect((await act(id, "accept", { prepMinutes: 20 }, other)).status).toBe(404);
      expect((await act(id, "accept", { prepMinutes: 20 }, customer)).status).toBe(403);
    });
  });

  describe("listados", () => {
    const list = (path: string, auth: Record<string, string>) =>
      http().get(path).set(auth).then((r) => ({ status: r.status, body: r.status === 200 ? orderListResponseSchema.parse(r.body) : r.body }));

    it("historial del cliente paginado por cursor, sin repetir ni saltar", async () => {
      const all = await list("/v1/me/orders?limit=50", customer);
      expect(all.body.orders.length).toBeGreaterThan(3);
      const first = await list("/v1/me/orders?limit=2", customer);
      const second = await list(`/v1/me/orders?limit=2&cursor=${first.body.nextCursor}`, customer);
      expect([...first.body.orders, ...second.body.orders].map((o: { id: string }) => o.id)).toEqual(
        all.body.orders.slice(0, 4).map((o: { id: string }) => o.id),
      );
      expect(all.body.orders[0]).toMatchObject({ storeName: "Asadero", itemCount: 1 });
    });

    it("bandeja del comercio filtrada por estado; otro cliente no ve pedidos ajenos", async () => {
      const ready = await list("/v1/merchant/orders?status=READY_FOR_PICKUP", merchant);
      expect(ready.body.orders.length).toBeGreaterThan(0);
      expect(new Set(ready.body.orders.map((o: { status: string }) => o.status))).toEqual(new Set(["READY_FOR_PICKUP"]));
      expect((await list("/v1/me/orders", await account("customer"))).body.orders).toEqual([]);
      expect((await list("/v1/merchant/orders", await account("merchant"))).body.orders).toEqual([]);
    });

    it("la bandeja trae en una sola respuesta lo mismo que los tres listados por estado", async () => {
      const inboxOf = (auth: Record<string, string>) => http().get("/v1/merchant/orders/inbox").set(auth);
      const { orders } = merchantInboxResponseSchema.parse((await inboxOf(merchant)).body);
      expect(orders.length).toBeGreaterThan(0);
      const byStatus = async (status: string) => (await list(`/v1/merchant/orders?status=${status}&limit=50`, merchant)).body.orders;
      for (const status of MERCHANT_INBOX_STATUSES) expect(orders.filter((o) => o.status === status)).toEqual(await byStatus(status));
      expect(orders.filter((o) => !(MERCHANT_INBOX_STATUSES as readonly string[]).includes(o.status))).toEqual([]);

      expect((await inboxOf(await account("merchant"))).body).toEqual({ orders: [] });
      expect((await inboxOf(customer)).status).toBe(403);
    });

    it("400 con un cursor inválido o un estado desconocido", async () => {
      expect((await list("/v1/me/orders?cursor=basura", customer)).status).toBe(400);
      expect((await list("/v1/merchant/orders?status=COOKING", merchant)).status).toBe(400);
    });
  });

  describe("cancelación", () => {
    async function placed(): Promise<string> {
      const line = { productId: ids.pollo, quantity: 1, optionIds: [ids.half] };
      const quoted = checkoutQuoteResponseSchema.parse((await quote([line])).body);
      const body = { storeId: ids.store, addressId: ids.address, lines: [line], paymentMethod: "cash", expectedTotal: quoted.pricing!.total };
      return orderResponseSchema.parse((await http().post("/v1/orders").set(customer).set("Idempotency-Key", uuidv7()).send(body)).body).order.id;
    }
    const cancel = (id: string, auth = customer, body: object = { reasonCode: "CHANGED_MIND" }) =>
      http().post(`/v1/orders/${id}/cancel`).set(auth).send(body);
    const accept = (id: string) => http().post(`/v1/merchant/orders/${id}/accept`).set(merchant).send({ prepMinutes: 20 });

    it("el cliente cancela mientras el comercio no aceptó", async () => {
      const id = await placed();
      const res = await cancel(id);
      expect([res.status, res.body.order.status, res.body.order.allowedActions]).toEqual([200, "CANCELLED", []]);
      expect(res.body.order.timeline.at(-1)).toMatchObject({ type: "customer.cancel", reasonCode: "CHANGED_MIND" });
    });

    it("después de aceptado el cliente ya no puede (409) y otro cliente recibe 404", async () => {
      const id = await placed();
      expect((await cancel(id, await account("customer"))).status).toBe(404);
      await accept(id);
      const res = await cancel(id);
      expect([res.status, res.body.code]).toEqual([409, "ORDER_TRANSITION_NOT_ALLOWED"]);
    });

    it("el admin cancela un pedido aceptado con nota; sin nota es 400 y sin rol 403", async () => {
      const id = await placed();
      await accept(id);
      const admin = await account("admin");
      const url = `/v1/admin/orders/${id}/cancel`;
      expect((await http().post(url).set(admin).send({ reasonCode: "OTHER" })).status).toBe(400);
      expect((await http().post(url).set(customer).send({ reasonCode: "OTHER", note: "x" })).status).toBe(403);
      const res = await http().post(url).set(admin).send({ reasonCode: "SUSPECTED_FRAUD", note: "Pedido de prueba" });
      expect([res.status, res.body.order.status]).toEqual([200, "CANCELLED"]);
    });
  });
});
