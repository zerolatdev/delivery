import { describe, expect, it } from "vitest";
import { cashError, parseCash, suggestedBill } from "./cash";

describe("«paga con»", () => {
  it.each([
    ["", { kind: "none" }],
    ["20", { kind: "amount", cents: 2000 }],
    ["$ 20,5", { kind: "amount", cents: 2050 }],
    ["12.05", { kind: "amount", cents: 1205 }],
    ["veinte", { kind: "invalid" }],
    ["20,505", { kind: "invalid" }],
  ])("%j → %o", (raw, expected) => expect(parseCash(raw)).toEqual(expected));

  it("debe cubrir el total; vacío no pide cambio", () => {
    expect(cashError(parseCash("10"), 1250)).toBe("tooLow");
    expect(cashError(parseCash("12,50"), 1250)).toBeNull();
    expect(cashError(parseCash(""), 1250)).toBeNull();
    expect(cashError(parseCash("x"), 1250)).toBe("invalid");
  });
});

describe("billete sugerido", () => {
  it.each([
    [1125, 2000],
    [1000, 2000],
    [450, 500],
    [9000, 10000],
  ])("total %d → %d", (total, bill) => expect(suggestedBill(total)).toEqual({ kind: "amount", cents: bill }));
  it("sin sugerencia para montos muy altos", () => expect(suggestedBill(10000)).toEqual({ kind: "none" }));
});
