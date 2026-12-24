import type { OrderTimelineEventDto } from "@delivery/shared";
import { describe, expect, it } from "vitest";
import { orderProgress } from "./order-progress";

const ev = (seq: number, toStatus: OrderTimelineEventDto["toStatus"], extra: Partial<OrderTimelineEventDto> = {}): OrderTimelineEventDto => ({
  seq,
  type: "place",
  fromStatus: null,
  toStatus,
  actorType: "customer",
  reasonCode: null,
  note: null,
  occurredAt: `2026-12-04T17:0${seq}:00.000Z`,
  ...extra,
});

describe("orderProgress", () => {
  it("marca los pasos alcanzados con su hora", () => {
    const p = orderProgress({ status: "ACCEPTED", timeline: [ev(1, "PLACED"), ev(2, "ACCEPTED"), ev(3, "ACCEPTED", { type: "merchant.update_eta" })] });
    expect(p.steps.map((s) => s.done)).toEqual([true, true, false, false, false]);
    expect(p.steps[1]?.at).toBe("2026-12-04T17:02:00.000Z");
    expect([p.headline, p.closed, p.reason]).toEqual(["orders.headline.accepted", false, null]);
  });

  it("retirado sin marcar «listo»: el paso saltado cuenta como hecho, sin hora", () => {
    const p = orderProgress({ status: "PICKED_UP", timeline: [ev(1, "PLACED"), ev(2, "ACCEPTED"), ev(3, "PICKED_UP")] });
    expect(p.steps.map((s) => s.done)).toEqual([true, true, true, true, false]);
    expect(p.steps[2]?.at).toBeNull();
  });

  it("rechazado: cerrado y con el motivo del comercio", () => {
    const p = orderProgress({ status: "REJECTED", timeline: [ev(1, "PLACED"), ev(2, "REJECTED", { actorType: "merchant", reasonCode: "OUT_OF_STOCK" })] });
    expect([p.headline, p.closed, p.reason]).toEqual(["orders.headline.rejected", true, "orders.reason.outOfStock"]);
  });

  it("cancelado por plazo vencido", () => {
    const p = orderProgress({ status: "CANCELLED", timeline: [ev(1, "PLACED"), ev(2, "CANCELLED", { actorType: "system", reasonCode: "MERCHANT_TIMEOUT" })] });
    expect(p.reason).toBe("orders.reason.merchantTimeout");
  });

  it("motivo sin texto propio (p. ej. OTHER) no muestra motivo", () => {
    const p = orderProgress({ status: "CANCELLED", timeline: [ev(1, "PLACED"), ev(2, "CANCELLED", { reasonCode: "OTHER" })] });
    expect(p.reason).toBeNull();
  });
});
