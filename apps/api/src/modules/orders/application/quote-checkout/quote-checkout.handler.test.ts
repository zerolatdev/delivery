import { describe, expect, it } from "vitest";
import { GeoPoint, Money } from "../../../../shared-kernel/index.js";
import type { DeliveryAddress } from "../../domain/order.js";
import type { MenuPricing } from "../../domain/ports/menu-pricer.js";
import { QuoteCheckout, type QuoteCheckoutCommand } from "./quote-checkout.handler.js";

const usd = (cents: number) => {
  const m = Money.fromCents(cents);
  if (!m.ok) throw new Error("monto");
  return m.value;
};
const point = (() => {
  const p = GeoPoint.create(-4.8686, -79.1325);
  if (!p.ok) throw new Error("punto");
  return p.value;
})();
const address: DeliveryAddress = { label: "Casa", location: point, reference: "Frente al parque", street: null, neighborhood: null };
const menu: MenuPricing = {
  store: { id: "s1", name: "Asadero", vertical: "restaurant", location: point, isOpen: true, minimumOrder: null },
  menuVersion: 7,
  lines: [{ productId: "p1", name: "Pollo", unitPrice: usd(500), options: [], quantity: 2, note: null }],
  issues: [],
};
const cmd: QuoteCheckoutCommand = { customerId: "c1", storeId: "s1", addressId: "a1", lines: [] };

function quote({ m = menu as MenuPricing | null, a = address as DeliveryAddress | null, fee = usd(150) as Money | null } = {}) {
  const handler = new QuoteCheckout(
    { price: async () => m },
    { find: async () => a },
    { quote: async () => fee },
  );
  return handler.execute(cmd, new Date());
}
const value = async (q: ReturnType<typeof quote>) => {
  const r = await q;
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
};

describe("QuoteCheckout", () => {
  it("cotiza líneas, tarifa y total sin problemas", async () => {
    const q = await value(quote());
    expect([q.pricing?.subtotal.cents, q.pricing?.deliveryFee.cents, q.pricing?.total.cents]).toEqual([1000, 150, 1150]);
    expect([q.menuVersion, q.issues, q.lines[0]?.lineTotal.cents]).toEqual([7, [], 1000]);
  });

  it.each([
    ["la dirección no es del cliente", { a: null }],
    ["el comercio no existe o no está publicado", { m: null }],
  ])("404 si %s", async (_name, over) => {
    const r = await quote(over);
    expect(r.ok || r.error.code).toBe("NOT_FOUND");
  });

  it("fuera de cobertura: sin precio y con el problema", async () => {
    const q = await value(quote({ fee: null }));
    expect([q.pricing, q.issues.map((i) => i.code)]).toEqual([null, ["OUTSIDE_SERVICE_AREA"]]);
  });

  it("comercio cerrado: cotiza igual pero avisa", async () => {
    const q = await value(quote({ m: { ...menu, store: { ...menu.store, isOpen: false } } }));
    expect([q.pricing?.total.cents, q.issues.map((i) => i.code)]).toEqual([1150, ["STORE_CLOSED"]]);
  });

  it("debajo del pedido mínimo (compara el subtotal, sin envío)", async () => {
    const q = await value(quote({ m: { ...menu, store: { ...menu.store, minimumOrder: usd(1001) } } }));
    expect(q.issues.map((i) => i.code)).toEqual(["BELOW_MINIMUM_ORDER"]);
  });

  it("líneas inválidas: sin precio y con los problemas del menú", async () => {
    const issue = { lineIndex: 1, code: "PRODUCT_UNAVAILABLE" as const, message: "Agotado" };
    const q = await value(quote({ m: { ...menu, issues: [issue] } }));
    expect([q.pricing, q.issues]).toEqual([null, [issue]]);
  });
});
