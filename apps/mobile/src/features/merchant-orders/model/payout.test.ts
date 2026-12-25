import { expect, it } from "vitest";
import { payoutPolling, payoutText } from "./payout";

const usd = (cents: number) => ({ cents, currency: "USD" as const });

it("dice cuánto le paga el repartidor y qué comisión se descontó; ya no se vuelve a consultar", () => {
  const payout = { subtotal: usd(1200), commission: usd(120), amount: usd(1080) };
  expect(payoutText(payout)).toEqual({ title: "El repartidor te paga $10,80", detail: "Comida $12,00 − comisión $1,20" });
  expect(payoutPolling(payout)).toBe(false);
});

it.each([null, undefined])("sin dato (%s) no muestra nada y vuelve a consultar", (payout) => {
  expect(payoutText(payout)).toBeNull();
  expect(payoutPolling(payout)).toBeGreaterThan(0);
});
