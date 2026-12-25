import { describe, expect, it } from "vitest";
import { Money } from "../../../shared-kernel/index.js";
import { type JournalLine, JournalEntry } from "./journal-entry.js";
import { deliveredLines, failedLines, pickedUpLines } from "./order-postings.js";
import { createOrderTerms } from "./order-terms.js";

const usd = (cents: number) => {
  const result = Money.fromCents(cents);
  if (!result.ok) throw new Error(`monto inválido: ${cents}`);
  return result.value;
};
const COURIER = "courier-1";
const terms = (subtotal: number, commissionBps = 1000, deliveryFee = 300) =>
  createOrderTerms({ orderId: "order-1", storeId: "store-1", subtotal: usd(subtotal), deliveryFee: usd(deliveryFee), commissionBps });

/** Positivo: el repartidor debe a la plataforma. Negativo: a su favor. */
const net = (lines: JournalLine[], kind: string) =>
  lines
    .filter((l) => l.account.kind === kind)
    .reduce((sum, l) => sum + (l.direction === "debit" ? l.amount.cents : -l.amount.cents), 0);

const isBalanced = (lines: JournalLine[]) =>
  JournalEntry.create({
    id: "e",
    kind: "order_delivered",
    idempotencyKey: "k",
    orderId: "order-1",
    note: null,
    createdBy: null,
    occurredAt: new Date(0),
    lines,
  }).ok;

describe("condiciones del pedido", () => {
  it("reparte la comida entre comisión y pago al comercio", () => {
    expect(terms(1200)).toMatchObject({ commissionBps: 1000, commission: usd(120), merchantPayout: usd(1080) });
    expect(terms(5)).toMatchObject({ commission: usd(1), merchantPayout: usd(4) });
  });
});

describe("asientos del pedido en efectivo", () => {
  it("al recoger, lo que pagó al comercio queda a favor del repartidor", () => {
    const lines = pickedUpLines(terms(1200), COURIER);
    expect(net(lines, "courier_balance")).toBe(-1080);
    expect(net(lines, "food_in_transit")).toBe(1080);
    expect(lines.find((l) => l.account.kind === "courier_balance")?.account.ownerId).toBe(COURIER);
  });

  it("tras entregar debe solo la comisión: el envío es suyo", () => {
    const lines = [...pickedUpLines(terms(1200), COURIER), ...deliveredLines(terms(1200), COURIER)];
    expect(net(lines, "courier_balance")).toBe(120);
    expect(net(lines, "food_in_transit")).toBe(0);
    expect(net(lines, "commission_revenue")).toBe(-120);
  });

  it("si la entrega falla y el comercio devolvió el dinero, queda en cero", () => {
    const lines = [...pickedUpLines(terms(1200), COURIER), ...failedLines(terms(1200), COURIER, "merchant")];
    expect(net(lines, "courier_balance")).toBe(0);
    expect(net(lines, "food_in_transit")).toBe(0);
  });

  it("si la entrega falla y asume la plataforma, el repartidor conserva su saldo a favor", () => {
    const lines = [...pickedUpLines(terms(1200), COURIER), ...failedLines(terms(1200), COURIER, "platform")];
    expect(net(lines, "courier_balance")).toBe(-1080);
    expect(net(lines, "failed_delivery_loss")).toBe(1080);
    expect(net(lines, "food_in_transit")).toBe(0);
  });

  it("un pedido con comida en cero no mueve dinero", () => {
    expect(pickedUpLines(terms(0), COURIER)).toEqual([]);
    expect(deliveredLines(terms(0), COURIER)).toEqual([]);
    expect(failedLines(terms(0), COURIER, "platform")).toEqual([]);
  });

  it("omite la línea de comisión cuando es cero", () => {
    expect(deliveredLines(terms(1200, 0), COURIER).map((l) => l.account.kind)).toEqual(["courier_balance", "food_in_transit"]);
  });

  it("cuadra para cualquier monto y tasa", () => {
    // Generador determinista: un fallo se reproduce siempre igual.
    let seed = 20261225;
    const next = (max: number) => (seed = (seed * 48_271) % 2_147_483_647) % max;
    for (let i = 0; i < 200; i++) {
      const t = terms(1 + next(50_000), next(10_000), next(1_000));
      expect(t.commission.add(t.merchantPayout).equals(t.subtotal)).toBe(true);
      for (const lines of [pickedUpLines(t, COURIER), deliveredLines(t, COURIER), failedLines(t, COURIER, "merchant"), failedLines(t, COURIER, "platform")]) {
        expect(lines.length === 0 || isBalanced(lines)).toBe(true);
      }
    }
  });
});
