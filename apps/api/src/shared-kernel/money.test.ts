import { describe, expect, it } from "vitest";
import { Money } from "./money.js";

const usd = (cents: number) => {
  const result = Money.fromCents(cents);
  if (!result.ok) throw new Error(`monto inválido: ${cents}`);
  return result.value;
};

describe("Money", () => {
  it("crea montos en centavos enteros", () => {
    expect(usd(250)).toMatchObject({ cents: 250, currency: "USD" });
    expect(usd(0).isZero()).toBe(true);
  });

  it.each([-1, 2.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1])("rechaza %d", (cents) => {
    const result = Money.fromCents(cents);
    expect(!result.ok && result.error.code).toBe("INVALID_MONEY");
  });

  it("suma y multiplica sin decimales", () => {
    expect(usd(150).add(usd(75)).cents).toBe(225);
    expect(usd(199).multiply(3).cents).toBe(597);
    expect(usd(199).multiply(0).isZero()).toBe(true);
    expect(Money.sum([usd(100), usd(250), usd(5)]).cents).toBe(355);
    expect(Money.sum([]).isZero()).toBe(true);
  });

  it("multiplicar por una cantidad no entera o negativa es un bug", () => {
    expect(() => usd(100).multiply(1.5)).toThrow(RangeError);
    expect(() => usd(100).multiply(-1)).toThrow(RangeError);
  });

  it("no desborda en silencio", () => {
    expect(() => usd(Number.MAX_SAFE_INTEGER).add(usd(1))).toThrow(RangeError);
  });

  it("compara montos", () => {
    expect(usd(100).isLessThan(usd(101))).toBe(true);
    expect(usd(101).isLessThan(usd(100))).toBe(false);
    expect(usd(100).equals(usd(100))).toBe(true);
    expect(usd(100).equals(usd(99))).toBe(false);
  });

  it("resta sin quedar en negativo", () => {
    expect(usd(1200).subtract(usd(120)).cents).toBe(1080);
    expect(usd(5).subtract(usd(5)).isZero()).toBe(true);
    expect(() => usd(100).subtract(usd(101))).toThrow(RangeError);
  });

  it.each([
    [1200, 1000, 120],
    [5, 1000, 1], // medio centavo hacia arriba
    [4, 1000, 0],
    [999, 0, 0],
    [999, 10_000, 999],
  ])("%d centavos a %d puntos básicos = %d", (cents, bps, expected) => {
    expect(usd(cents).percentBps(bps).cents).toBe(expected);
  });

  it.each([-1, 10_001, 12.5])("un porcentaje de %d puntos básicos es un bug", (bps) => {
    expect(() => usd(100).percentBps(bps)).toThrow(RangeError);
  });
});
