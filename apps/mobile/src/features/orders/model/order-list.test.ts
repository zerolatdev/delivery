import type { OrderSummaryDto } from "@delivery/shared";
import { describe, expect, it } from "vitest";
import { shortDate, splitOrders, statusTone } from "./order-list";

const o = (id: string, status: OrderSummaryDto["status"]): OrderSummaryDto => ({
  id,
  storeId: "s",
  storeName: "Sabor",
  status,
  createdAt: "2026-11-24T17:00:00.000Z",
  total: { cents: 1125, currency: "USD" },
  itemCount: 2,
});

describe("lista de pedidos", () => {
  it("separa en curso y anteriores sin perder el orden", () => {
    const { active, past } = splitOrders([o("1", "PICKED_UP"), o("2", "DELIVERED"), o("3", "PLACED"), o("4", "CANCELLED")]);
    expect([active.map((x) => x.id), past.map((x) => x.id)]).toEqual([["1", "3"], ["2", "4"]]);
  });

  it("tono por estado", () => {
    expect([statusTone("DELIVERED"), statusTone("REJECTED"), statusTone("ACCEPTED")]).toEqual(["success", "danger", "brand"]);
  });

  it("fecha corta en español", () => {
    expect(shortDate(new Date(2026, 10, 24, 12).toISOString())).toBe("Mar 24 nov");
  });
});
