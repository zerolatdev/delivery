import type { OrderStatus, OrderSummaryDto } from "@delivery/shared";
import { describe, expect, it } from "vitest";
import { groupInbox } from "./inbox";

const order = (id: string, status: OrderStatus) => ({ id, status }) as OrderSummaryDto;

describe("bandeja por pestañas", () => {
  it("reparte los pedidos por estado conservando el orden del API", () => {
    const groups = groupInbox([order("c", "PLACED"), order("b", "ACCEPTED"), order("a", "PLACED")]);
    expect(groups.PLACED.map((o) => o.id)).toEqual(["c", "a"]);
    expect(groups.ACCEPTED.map((o) => o.id)).toEqual(["b"]);
    expect(groups.READY_FOR_PICKUP).toEqual([]);
  });
});
