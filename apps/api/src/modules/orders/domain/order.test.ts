import { describe, expect, it } from "vitest";
import { GeoPoint, Money } from "../../../shared-kernel/index.js";
import { toDomainEvent } from "./order-events.js";
import { Order, type OrderId, type PlaceOrderInput } from "./order.js";

const usd = (cents: number) => {
  const m = Money.fromCents(cents);
  if (!m.ok) throw new Error(m.error.message);
  return m.value;
};
const point = GeoPoint.create(-4.8686, -79.1325);
if (!point.ok) throw new Error("punto inválido");

const now = new Date("2026-12-04T12:00:00-05:00");
const minutes = (n: number) => new Date(now.getTime() + n * 60_000);
const merchant = { type: "merchant", id: "m-1" } as const;

const input: PlaceOrderInput = {
  id: "0190f000-0000-7000-8000-000000000001" as OrderId,
  customerId: "c-1",
  storeId: "s-1",
  storeName: "Asadero El Zumbeño",
  vertical: "restaurant",
  lines: [
    {
      productId: "p-1",
      name: " Pollo asado ",
      unitPrice: usd(500),
      options: [{ optionId: "o-1", name: "Extra queso", priceDelta: usd(75) }],
      quantity: 2,
      note: "  ",
    },
    { productId: "p-2", name: "Cola", unitPrice: usd(100), options: [], quantity: 1, note: null },
  ],
  deliveryFee: usd(150),
  cashChangeFor: null,
  deliveryAddress: { label: "Casa", location: point.value, reference: "Frente al parque", street: null, neighborhood: null },
  customerNote: null,
  merchantResponseMinutes: 5,
};

const placed = (overrides: Partial<PlaceOrderInput> = {}) => {
  const result = Order.place({ ...input, ...overrides }, now);
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
};

describe("Order.place", () => {
  it("calcula líneas y totales en centavos", () => {
    const { state } = placed();
    expect(state.lines.map((l) => [l.name, l.note, l.lineTotal.cents])).toEqual([
      ["Pollo asado", null, 1150],
      ["Cola", null, 100],
    ]);
    expect([state.pricing.subtotal.cents, state.pricing.deliveryFee.cents, state.pricing.total.cents]).toEqual([
      1250, 150, 1400,
    ]);
  });

  it("queda en PLACED con plazo de respuesta y el evento place pendiente", () => {
    const order = placed();
    expect(order.state).toMatchObject({ status: "PLACED", seq: 1, merchantResponseDueAt: minutes(5) });
    expect(order.pullPendingEvents()).toEqual([
      expect.objectContaining({ seq: 1, type: "place", fromStatus: null, toStatus: "PLACED", actor: { type: "customer", id: "c-1" } }),
    ]);
    expect(order.pullPendingEvents()).toEqual([]);
  });

  it.each([
    ["sin líneas", { lines: [] }],
    ["cantidad 0", { lines: [{ ...input.lines[0]!, quantity: 0 }] }],
    ["cantidad 51", { lines: [{ ...input.lines[0]!, quantity: 51 }] }],
    ["«paga con» menor al total", { cashChangeFor: usd(1399) }],
    ["nota muy larga", { customerNote: "x".repeat(281) }],
  ] as const)("rechaza %s", (_name, overrides) => {
    const result = Order.place({ ...input, ...overrides } as PlaceOrderInput, now);
    expect(result.ok || result.error.code).toBe("INVALID_ORDER");
  });

  it("acepta «paga con» igual al total", () => expect(placed({ cashChangeFor: usd(1400) }).state.cashChangeFor?.cents).toBe(1400));
});

describe("Order.apply", () => {
  it("aceptar fija la hora estimada y registra el evento con su payload", () => {
    const order = placed();
    order.pullPendingEvents();
    expect(order.apply(merchant, { type: "merchant.accept", prepMinutes: 20 }, minutes(1)).ok).toBe(true);
    expect(order.state).toMatchObject({ status: "ACCEPTED", seq: 2, estimatedReadyAt: minutes(21) });
    expect(order.pullPendingEvents()).toEqual([
      {
        seq: 2,
        type: "merchant.accept",
        fromStatus: "PLACED",
        toStatus: "ACCEPTED",
        actor: merchant,
        reasonCode: null,
        note: null,
        payload: { prepMinutes: 20 },
        occurredAt: minutes(1),
      },
    ]);
  });

  it("una anotación sube seq sin cambiar el estado", () => {
    const order = placed();
    order.apply(merchant, { type: "merchant.accept", prepMinutes: 20 }, minutes(1));
    order.apply(merchant, { type: "merchant.update_eta", prepMinutes: 30 }, minutes(10));
    expect(order.state).toMatchObject({ status: "ACCEPTED", seq: 3, estimatedReadyAt: minutes(40) });
  });

  it("el plazo vencido cancela con motivo MERCHANT_TIMEOUT", () => {
    const order = placed();
    order.pullPendingEvents();
    order.apply({ type: "system", id: null }, { type: "system.merchant_timeout" }, minutes(5));
    expect(order.pullPendingEvents()[0]).toMatchObject({ toStatus: "CANCELLED", reasonCode: "MERCHANT_TIMEOUT" });
  });

  it("un comando rechazado no cambia nada ni deja eventos", () => {
    const order = placed();
    order.pullPendingEvents();
    const result = order.apply({ type: "customer", id: "c-1" }, { type: "merchant.mark_ready" }, minutes(1));
    expect(result.ok || result.error.code).toBe("ORDER_TRANSITION_NOT_ALLOWED");
    expect(order.state).toMatchObject({ status: "PLACED", seq: 1 });
    expect(order.pullPendingEvents()).toEqual([]);
  });

  it("acciones permitidas según el actor", () => {
    expect(placed().allowedActionsFor("customer")).toEqual(["cancel"]);
  });
});

describe("toDomainEvent", () => {
  it("publica orders.<hecho> sin datos personales y omite anotaciones", () => {
    const order = placed();
    order.apply(merchant, { type: "merchant.accept", prepMinutes: 20 }, minutes(1));
    order.apply(merchant, { type: "merchant.update_eta", prepMinutes: 30 }, minutes(2));
    const ref = { id: order.state.id, storeId: "s-1", customerId: "c-1", totalCents: 1400 };
    const events = order.pullPendingEvents().map((e) => toDomainEvent(ref, e));
    expect(events.map((e) => e?.type ?? null)).toEqual(["orders.placed", "orders.accepted", null]);
    expect(Object.keys(events[1]?.payload as object)).not.toContain("deliveryAddress");
  });
});
