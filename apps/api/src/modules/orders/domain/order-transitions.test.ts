import { ORDER_ACTOR_TYPES, ORDER_STATUSES } from "@delivery/shared";
import { describe, expect, it } from "vitest";
import type { OrderCommand, OrderCommandType, OrderStatus } from "./order-status.js";
import { allowedActions, type OrderView, transition } from "./order-transitions.js";

const due = new Date("2026-12-04T12:05:00-05:00");
const before = new Date("2026-12-04T12:04:59-05:00");
const after = new Date("2026-12-04T12:05:00-05:00");

/** Un comando válido de cada tipo y el momento en que sus guards pasan. */
const VALID: Record<OrderCommandType, { command: OrderCommand; now: Date }> = {
  "merchant.accept": { command: { type: "merchant.accept", prepMinutes: 20 }, now: before },
  "merchant.reject": { command: { type: "merchant.reject", reasonCode: "TOO_BUSY" }, now: before },
  "customer.cancel": { command: { type: "customer.cancel", reasonCode: "CHANGED_MIND" }, now: before },
  "system.merchant_timeout": { command: { type: "system.merchant_timeout" }, now: after },
  "merchant.mark_ready": { command: { type: "merchant.mark_ready" }, now: before },
  "merchant.cancel": { command: { type: "merchant.cancel", reasonCode: "OUT_OF_STOCK" }, now: before },
  "merchant.update_eta": { command: { type: "merchant.update_eta", prepMinutes: 30 }, now: before },
  "admin.cancel": { command: { type: "admin.cancel", reasonCode: "OTHER", note: "Duplicado" }, now: before },
  "courier.confirm_pickup": { command: { type: "courier.confirm_pickup" }, now: before },
  "courier.confirm_delivery": { command: { type: "courier.confirm_delivery", cashCollectedCents: 1250 }, now: before },
  "courier.report_failure": { command: { type: "courier.report_failure", reasonCode: "NO_ANSWER" }, now: before },
  "admin.resolve_failure": {
    command: { type: "admin.resolve_failure", resolution: "CANCELLED", foodCostPaidBy: "platform", note: "Cliente no apareció" },
    now: before,
  },
  "dispatch.courier_assigned": { command: { type: "dispatch.courier_assigned", courierId: "c-1" }, now: before },
  "dispatch.courier_unassigned": { command: { type: "dispatch.courier_unassigned" }, now: before },
};

/** Especificación escrita a mano (no derivada de la tabla): `estado evento actor → destino`. */
const SPEC = `
  PLACED            merchant.accept             merchant → ACCEPTED
  PLACED            merchant.reject             merchant → REJECTED
  PLACED            customer.cancel             customer → CANCELLED
  PLACED            system.merchant_timeout     system   → CANCELLED
  ACCEPTED          merchant.mark_ready         merchant → READY_FOR_PICKUP
  ACCEPTED          merchant.cancel             merchant → CANCELLED
  ACCEPTED          merchant.update_eta         merchant → ACCEPTED
  ACCEPTED          admin.cancel                admin    → CANCELLED
  READY_FOR_PICKUP  admin.cancel                admin    → CANCELLED
  ACCEPTED          courier.confirm_pickup      courier  → PICKED_UP
  READY_FOR_PICKUP  courier.confirm_pickup      courier  → PICKED_UP
  PICKED_UP         courier.confirm_delivery    courier  → DELIVERED
  PICKED_UP         courier.report_failure      courier  → DELIVERY_FAILED
  DELIVERY_FAILED   admin.resolve_failure       admin    → CANCELLED
  ACCEPTED          dispatch.courier_assigned   system   → ACCEPTED
  READY_FOR_PICKUP  dispatch.courier_assigned   system   → READY_FOR_PICKUP
  ACCEPTED          dispatch.courier_unassigned system   → ACCEPTED
  READY_FOR_PICKUP  dispatch.courier_unassigned system   → READY_FOR_PICKUP
`;
const allowed = new Map(
  SPEC.trim()
    .split("\n")
    .map((line) => line.trim().split(/\s+/))
    .map(([from, event, actor, , to]) => [`${from} ${event} ${actor}`, to as OrderStatus]),
);
const eventAllowedIn = (status: string, event: string) => [...allowed.keys()].some((k) => k.startsWith(`${status} ${event} `));

const view = (status: OrderStatus): OrderView => ({ status, merchantResponseDueAt: due, totalCents: 1250 });
const TERMINAL = new Set(["DELIVERED", "REJECTED", "CANCELLED"]);

const matrix = ORDER_STATUSES.flatMap((status) =>
  (Object.keys(VALID) as OrderCommandType[]).flatMap((event) => ORDER_ACTOR_TYPES.map((actor) => [status, event, actor] as const)),
);

describe("transition: matriz exhaustiva estado × evento × actor", () => {
  it.each(matrix)("%s %s %s", (status, event, actorType) => {
    const { command, now } = VALID[event];
    const result = transition(view(status), { type: actorType, id: "a-1" }, command, now);
    const expected = allowed.get(`${status} ${event} ${actorType}`);
    if (expected) {
      expect(result).toEqual({ ok: true, value: { to: expected, statusChanged: expected !== status } });
    } else if (TERMINAL.has(status)) {
      expect(result.ok || result.error.code).toBe("ORDER_CLOSED");
    } else if (eventAllowedIn(status, event)) {
      expect(result.ok || result.error.code).toBe("FORBIDDEN");
    } else {
      expect(result.ok || result.error.code).toBe("ORDER_TRANSITION_NOT_ALLOWED");
    }
  });
});

describe("guards", () => {
  const merchant = { type: "merchant", id: "m-1" } as const;
  const errorCode = (status: OrderStatus, actor: Parameters<typeof transition>[1], command: OrderCommand, now = before) => {
    const result = transition(view(status), actor, command, now);
    return result.ok ? "ok" : result.error.code;
  };

  it.each([4, 121, 20.5])("aceptar con %d minutos falla", (prepMinutes) => {
    expect(errorCode("PLACED", merchant, { type: "merchant.accept", prepMinutes })).toBe("PREP_TIME_OUT_OF_RANGE");
  });
  it("aceptar después del plazo falla", () => {
    expect(errorCode("PLACED", merchant, { type: "merchant.accept", prepMinutes: 20 }, after)).toBe("MERCHANT_RESPONSE_EXPIRED");
  });
  it("el sistema no cancela antes del plazo", () => {
    expect(errorCode("PLACED", { type: "system", id: null }, { type: "system.merchant_timeout" }, before)).toBe(
      "MERCHANT_RESPONSE_NOT_DUE",
    );
  });
  it("el admin debe dejar una nota", () => {
    const admin = { type: "admin", id: "ad-1" } as const;
    expect(errorCode("ACCEPTED", admin, { type: "admin.cancel", reasonCode: "OTHER", note: "  " })).toBe("NOTE_REQUIRED");
  });
  it.each([null, 1000])("entregar con efectivo cobrado %s ≠ total falla", (cashCollectedCents) => {
    const courier = { type: "courier", id: "c-1" } as const;
    expect(errorCode("PICKED_UP", courier, { type: "courier.confirm_delivery", cashCollectedCents })).toBe(
      "CASH_AMOUNT_MISMATCH",
    );
  });
  it("resolver una entrega fallida puede terminar en entregado", () => {
    const command = { type: "admin.resolve_failure", resolution: "DELIVERED", note: "Se entregó al vecino" } as const;
    expect(transition(view("DELIVERY_FAILED"), { type: "admin", id: "ad-1" }, command, before)).toEqual({
      ok: true,
      value: { to: "DELIVERED", statusChanged: true },
    });
  });
});

describe("allowedActions", () => {
  it.each([
    ["PLACED", "customer", ["cancel"]],
    ["ACCEPTED", "customer", []],
    ["PLACED", "merchant", ["accept", "reject"]],
    ["ACCEPTED", "merchant", ["mark_ready", "merchant_cancel"]],
    ["ACCEPTED", "courier", ["confirm_pickup"]],
    ["READY_FOR_PICKUP", "courier", ["confirm_pickup"]],
    ["PICKED_UP", "courier", ["confirm_delivery", "report_failure"]],
    ["DELIVERED", "merchant", []],
  ] as const)("%s para %s → %o", (status, actor, expected) => {
    expect(allowedActions(status, actor)).toEqual(expected);
  });
});
