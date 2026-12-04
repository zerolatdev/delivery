import { DELIVERY_STATUSES, type DeliveryStatus } from "@delivery/shared";
import { describe, expect, it } from "vitest";
import { canTransition, isTerminal } from "./delivery-status.js";

const allowed: ReadonlyArray<[DeliveryStatus, DeliveryStatus]> = [
  ["OPEN", "ASSIGNED"],
  ["OPEN", "CANCELLED"],
  ["ASSIGNED", "PICKED_UP"],
  ["ASSIGNED", "OPEN"],
  ["ASSIGNED", "CANCELLED"],
  ["PICKED_UP", "DELIVERED"],
  ["PICKED_UP", "FAILED"],
];

describe("tabla de transiciones de la entrega", () => {
  it("permite exactamente los pares de la tabla y rechaza todos los demás", () => {
    for (const from of DELIVERY_STATUSES) {
      for (const to of DELIVERY_STATUSES) {
        const expected = allowed.some(([f, t]) => f === from && t === to);
        expect(canTransition(from, to), `${from} → ${to}`).toBe(expected);
      }
    }
  });

  it("después del retiro no se puede cancelar", () => {
    expect(canTransition("PICKED_UP", "CANCELLED")).toBe(false);
  });

  it("DELIVERED, FAILED y CANCELLED son terminales", () => {
    expect(DELIVERY_STATUSES.filter(isTerminal)).toEqual(["DELIVERED", "FAILED", "CANCELLED"]);
  });
});
