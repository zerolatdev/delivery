import type { OrderTrackingResponse } from "@delivery/shared";
import { describe, expect, it } from "vitest";
import { courierView, etaWindow } from "./courier-tracking";

const now = new Date(2026, 11, 4, 12, 31).getTime();
const position = { location: { lat: -4.86, lng: -79.13 }, recordedAt: new Date(now - 130_000).toISOString() };
const tracking = (over: Partial<OrderTrackingResponse>): OrderTrackingResponse => ({ status: "PICKED_UP", position, stale: false, etaSeconds: 480, ...over });

describe("etaWindow", () => {
  it("da un rango en horas redondas de 5 min, nunca una hora exacta", () => {
    expect(etaWindow(480, now)).toEqual({ from: "12:40", to: "12:50" });
    // Llegando: el rango no se cierra en un solo punto.
    expect(etaWindow(0, now)).toEqual({ from: "12:35", to: "12:40" });
  });
});

describe("courierView", () => {
  it("antes del retiro dice si ya hay repartidor, sin mapa", () => {
    expect(courierView(tracking({ status: "OPEN", position: null, etaSeconds: null }), now)).toEqual({ message: "orders.tracking.searching", map: null });
    expect(courierView(tracking({ status: "ASSIGNED", position: null, etaSeconds: null }), now)).toEqual({ message: "orders.tracking.assigned", map: null });
  });

  it("en camino: posición y rango de llegada", () => {
    expect(courierView(tracking({}), now)).toEqual({
      message: null,
      map: { courier: position.location, eta: { from: "12:40", to: "12:50" }, staleMinutes: null },
    });
  });

  it("posición vieja: dice de cuándo es y no promete hora de llegada", () => {
    expect(courierView(tracking({ stale: true }), now)?.map).toEqual({ courier: position.location, eta: null, staleMinutes: 2 });
  });

  it("en camino sin posición (el repartidor no comparte ubicación)", () => {
    expect(courierView(tracking({ position: null, etaSeconds: null }), now)).toEqual({ message: "orders.tracking.noPosition", map: null });
  });

  it("entrega cerrada: no hay nada que seguir", () => {
    for (const status of ["DELIVERED", "FAILED", "CANCELLED"] as const) expect(courierView(tracking({ status }), now)).toBeNull();
  });
});
