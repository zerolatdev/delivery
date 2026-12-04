import type { INestApplication } from "@nestjs/common";
import { addressResponseSchema, checkoutQuoteResponseSchema, merchantStoreResponseSchema, orderResponseSchema } from "@delivery/shared";
import request from "supertest";
import { v7 as uuidv7 } from "uuid";
import type { Db } from "../../src/platform/db/index.js";
import { accountRoles, accounts } from "../../src/modules/identity/infrastructure/persistence/identity.schema.js";
import type { FakeAccessTokenVerifier } from "../fakes/fake-access-token-verifier.js";

export const zumba = { lat: -4.8686, lng: -79.1325 };
const always = [0, 1, 2, 3, 4, 5, 6].flatMap((weekday) => [
  { weekday, opensAt: "00:00", closesAt: "12:00" },
  { weekday, opensAt: "12:00", closesAt: "00:00" },
]);

export type Role = "customer" | "merchant" | "courier" | "admin";
export interface TestAccount {
  readonly id: string;
  readonly auth: Record<string, string>;
}

/**
 * Un comercio publicado con un producto y un cliente con dirección, montados por HTTP como en la app.
 * Para pruebas e2e que necesitan pedidos reales (orders, dispatch, notifications).
 */
export async function marketplace(app: INestApplication, db: Db, tokens: FakeAccessTokenVerifier) {
  const http = () => request(app.getHttpServer());

  async function account(role: Role): Promise<TestAccount> {
    const id = uuidv7();
    await db.insert(accounts).values({ id, email: `${id}@example.com`, status: "active" });
    await db.insert(accountRoles).values({ accountId: id, role, status: "approved" });
    return { id, auth: { Authorization: `Bearer ${tokens.issue(id)}` } };
  }

  const merchant = await account("merchant");
  const profile = { name: "Asadero El Cerro", description: null, location: zumba, prepTimeMinutes: 20, minimumOrderCents: null };
  const storeId = merchantStoreResponseSchema.parse((await http().put("/v1/merchant/store").set(merchant.auth).send(profile)).body).store.id;
  await http().put("/v1/merchant/store/schedule").set(merchant.auth).send({ slots: always });
  await http().post("/v1/merchant/store/publish").set(merchant.auth);
  const category = uuidv7();
  await http().put(`/v1/merchant/categories/${category}`).set(merchant.auth).send({ name: "Platos", sortOrder: 0, visible: true });
  const productId = uuidv7();
  const half = uuidv7();
  const product = {
    categoryId: category,
    name: "Pollo asado",
    description: null,
    priceCents: 500,
    attributes: {},
    sortOrder: 0,
    optionGroups: [{ id: uuidv7(), name: "Tamaño", minSelect: 1, maxSelect: 1, options: [{ id: half, name: "Medio", priceDeltaCents: 0, available: true }] }],
  };
  const saved = await http().put(`/v1/merchant/products/${productId}`).set(merchant.auth).send(product);
  if (saved.status !== 204) throw new Error(`No se pudo crear el producto: ${saved.status}`);

  const customer = await account("customer");
  const dropoff = { label: "Casa", location: { lat: -4.8692, lng: -79.1318 }, reference: "Frente al parque central", neighborhood: "Central" };
  const created = await http().post("/v1/me/addresses").set(customer.auth).set("Idempotency-Key", uuidv7()).send(dropoff);
  const addressId = addressResponseSchema.parse(created.body).address.id;

  /** Pedido en efectivo del cliente; devuelve su id y total. */
  async function placeOrder(): Promise<{ orderId: string; totalCents: number }> {
    const line = { productId, quantity: 1, optionIds: [half] };
    const quoted = checkoutQuoteResponseSchema.parse((await http().post("/v1/checkout/quote").set(customer.auth).send({ storeId, addressId, lines: [line] })).body);
    const body = { storeId, addressId, lines: [line], paymentMethod: "cash", expectedTotal: quoted.pricing!.total };
    const res = await http().post("/v1/orders").set(customer.auth).set("Idempotency-Key", uuidv7()).send(body);
    const order = orderResponseSchema.parse(res.body).order;
    return { orderId: order.id, totalCents: quoted.pricing!.total.cents };
  }

  const merchantAction = (orderId: string, action: string, body: object = {}) =>
    http().post(`/v1/merchant/orders/${orderId}/${action}`).set(merchant.auth).set("Idempotency-Key", uuidv7()).send(body);

  return { account, merchant, customer, storeId, dropoff, placeOrder, merchantAction };
}
