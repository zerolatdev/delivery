import { describe, expect, it } from "vitest";
import { ApiError } from "@/shared/api-client/errors";
import { formatMoney } from "@/shared/lib/format-money";
import { catalogErrorMessage } from "./catalog-error";
import { optionRule } from "./option-rule";
import { storeStatus } from "./store-status";

/** Hora local de Ecuador (UTC−5). 2026-12-07 es lunes. */
const ec = (day: number, hhmm: string) => new Date(`2026-12-${String(day).padStart(2, "0")}T${hhmm}:00-05:00`);

describe("formatMoney", () => {
  it.each([
    [0, "$0,00"],
    [5, "$0,05"],
    [250, "$2,50"],
    [125_000, "$1.250,00"],
    [123_456_789, "$1.234.567,89"],
  ])("%d centavos → %s", (cents, text) => expect(formatMoney(cents)).toBe(text));
});

describe("storeStatus", () => {
  const now = ec(7, "16:00");
  const closedUntil = (d: Date) => ({ isOpen: false, nextOpensAt: d.toISOString() });

  it("abierto o cerrado sin horario", () => {
    expect(storeStatus({ isOpen: true, nextOpensAt: null }, now)).toEqual({ key: "catalog.status.open" });
    expect(storeStatus({ isOpen: false, nextOpensAt: null }, now)).toEqual({ key: "catalog.status.closed" });
  });

  it("hoy, mañana u otro día, en hora de Ecuador", () => {
    expect(storeStatus(closedUntil(ec(7, "18:00")), now)).toEqual({ key: "catalog.status.opensToday", params: { time: "18:00" } });
    expect(storeStatus(closedUntil(ec(8, "11:00")), now)).toEqual({ key: "catalog.status.opensTomorrow", params: { time: "11:00" } });
    expect(storeStatus(closedUntil(ec(14, "11:30")), now)).toEqual({
      key: "catalog.status.opensOn",
      params: { time: "11:30", day: "lunes" },
    });
  });

  it("cuenta los días en hora de Ecuador aunque en UTC ya sea mañana", () => {
    // Lunes 20:00 en Zumba = martes 01:00 UTC; abre el lunes 21:00 → «hoy».
    expect(storeStatus(closedUntil(ec(7, "21:00")), ec(7, "20:00")).key).toBe("catalog.status.opensToday");
  });
});

describe("optionRule", () => {
  it.each([
    [{ minSelect: 1, maxSelect: 1 }, { key: "catalog.options.exactly", params: { count: "1" } }],
    [{ minSelect: 0, maxSelect: 3 }, { key: "catalog.options.upTo", params: { max: "3" } }],
    [{ minSelect: 1, maxSelect: 2 }, { key: "catalog.options.between", params: { min: "1", max: "2" } }],
  ])("%o", (group, text) => expect(optionRule(group)).toEqual(text));
});

describe("catalogErrorMessage", () => {
  it("traduce comercio inexistente, falta de señal y lo inesperado", () => {
    expect(catalogErrorMessage(new ApiError("http", 404, "x", { code: "STORE_NOT_FOUND" }))).toBe("catalog.error.storeNotFound");
    expect(catalogErrorMessage(new ApiError("network", null, "x"))).toBe("catalog.error.network");
    expect(catalogErrorMessage(new Error("x"))).toBe("catalog.error.unexpected");
  });
});
