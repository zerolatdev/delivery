import { describe, expect, it } from "vitest";
import { balanceHint, balanceText, entryAmount } from "./cash-summary";

const usd = (cents: number) => ({ cents, currency: "USD" as const });

describe("«Mi efectivo»", () => {
  it.each([
    ["owes", 120, "Debes $1,20"],
    ["in_favor", 1080, "A tu favor $10,80"],
    ["settled", 0, "Estás al día"],
  ] as const)("saldo %s", (side, cents, text) => {
    expect(balanceText({ side, balance: usd(cents) })).toBe(text);
  });

  it("en el tope explica cómo volver a aceptar; antes, dónde está el tope", () => {
    expect(balanceHint({ side: "owes", limit: usd(2000), canAccept: false })).toBe("Entrega el efectivo para aceptar más pedidos.");
    expect(balanceHint({ side: "owes", limit: usd(2000), canAccept: true })).toContain("$20,00");
  });

  it("el signo dice si el movimiento sube o baja la deuda", () => {
    expect(entryAmount({ effect: "increases_debt", amount: usd(500) })).toBe("+$5,00");
    expect(entryAmount({ effect: "decreases_debt", amount: usd(450) })).toBe("−$4,50");
  });
});
