import { describe, expect, it } from "vitest";
import { GeoPoint, Money } from "../../../shared-kernel/index.js";
import { Delivery, type OpenDeliveryInput } from "./delivery.js";

const must = <T>(r: { ok: true; value: T } | { ok: false }): T => {
  if (!r.ok) throw new Error("se esperaba ok");
  return r.value;
};
const t0 = new Date("2026-12-04T15:00:00Z");
const later = (minutes: number) => new Date(t0.getTime() + minutes * 60_000);
const input: OpenDeliveryInput = {
  id: "0193a6f4-0000-7000-8000-000000000001",
  orderId: "0193a6f4-0000-7000-8000-000000000002",
  customerId: "0193a6f4-0000-7000-8000-000000000003",
  merchantName: "Asadero El Cerro",
  pickup: must(GeoPoint.create(-4.8686, -79.1325)),
  dropoff: { location: must(GeoPoint.create(-4.87, -79.13)), reference: "Casa verde", street: null, neighborhood: "Central" },
  cashToCollect: must(Money.fromCents(1250)),
  merchantPayout: must(Money.fromCents(1080)),
};
const ana = "courier-ana";
const luis = "courier-luis";

function assignedTo(courierId: string) {
  const delivery = Delivery.open(input, t0);
  must(delivery.accept(courierId, later(1)));
  delivery.pullPendingEvents();
  return delivery;
}

describe("Delivery", () => {
  it("se abre sin repartidor y registra el hecho", () => {
    const delivery = Delivery.open(input, t0);
    expect(delivery.state).toMatchObject({ status: "OPEN", courierId: null, version: 1, openedAt: t0 });
    expect(delivery.pullPendingEvents()).toEqual([
      { fromStatus: null, toStatus: "OPEN", actor: { type: "system", id: null }, reasonCode: null, note: null, occurredAt: t0 },
    ]);
    expect(delivery.pullPendingEvents()).toEqual([]);
  });

  it("el primero que acepta se la queda; el segundo recibe ALREADY_ASSIGNED", () => {
    const delivery = Delivery.open(input, t0);
    expect(delivery.accept(ana, later(1)).ok).toBe(true);
    expect(delivery.state).toMatchObject({ status: "ASSIGNED", courierId: ana, assignedAt: later(1) });
    const second = delivery.accept(luis, later(1));
    expect(second.ok ? null : second.error.code).toBe("ALREADY_ASSIGNED");
  });

  it("no se acepta una entrega cancelada", () => {
    const delivery = Delivery.open(input, t0);
    must(delivery.cancel("ORDER_CANCELLED", later(1)));
    const result = delivery.accept(ana, later(2));
    expect(result.ok ? null : result.error.code).toBe("DELIVERY_TRANSITION_NOT_ALLOWED");
  });

  it("ciclo completo: retiro y entrega por el repartidor asignado", () => {
    const delivery = assignedTo(ana);
    must(delivery.confirmPickup(ana, later(10)));
    must(delivery.complete(ana, later(20)));
    expect(delivery.state).toMatchObject({ status: "DELIVERED", pickedUpAt: later(10), version: 4 });
    expect(delivery.pullPendingEvents().map((e) => [e.fromStatus, e.toStatus, e.actor.id])).toEqual([
      ["ASSIGNED", "PICKED_UP", ana],
      ["PICKED_UP", "DELIVERED", ana],
    ]);
  });

  it("otro repartidor no puede actuar sobre la entrega: DELIVERY_NOT_FOUND (no revela que existe)", () => {
    const delivery = assignedTo(ana);
    for (const result of [
      delivery.confirmPickup(luis, later(5)),
      delivery.release(luis, { reasonCode: "OTHER" }, later(5)),
      delivery.complete(luis, later(5)),
      delivery.fail(luis, { reasonCode: "NO_ANSWER" }, later(5)),
    ]) {
      expect(result.ok ? null : result.error.code).toBe("DELIVERY_NOT_FOUND");
    }
    expect(delivery.state.status).toBe("ASSIGNED");
  });

  it("no se entrega sin retirar", () => {
    const result = assignedTo(ana).complete(ana, later(5));
    expect(result.ok ? null : result.error.code).toBe("DELIVERY_TRANSITION_NOT_ALLOWED");
  });

  it("liberar antes del retiro la vuelve a abrir con motivo; otro la puede tomar", () => {
    const delivery = assignedTo(ana);
    must(delivery.release(ana, { reasonCode: "VEHICLE_PROBLEM", note: "  se pinchó la llanta " }, later(3)));
    expect(delivery.state).toMatchObject({ status: "OPEN", courierId: null, assignedAt: null });
    expect(delivery.pullPendingEvents()).toMatchObject([{ toStatus: "OPEN", reasonCode: "VEHICLE_PROBLEM", note: "se pinchó la llanta" }]);
    expect(delivery.accept(luis, later(4)).ok).toBe(true);
  });

  it("después del retiro no se libera ni se cancela; sí puede fallar con motivo", () => {
    const delivery = assignedTo(ana);
    must(delivery.confirmPickup(ana, later(5)));
    expect(delivery.release(ana, { reasonCode: "OTHER" }, later(6)).ok).toBe(false);
    expect(delivery.cancel("ORDER_CANCELLED", later(6)).ok).toBe(false);
    must(delivery.fail(ana, { reasonCode: "NO_ANSWER" }, later(7)));
    expect(delivery.state.status).toBe("FAILED");
  });

  it("cancelar dos veces no falla ni registra otro hecho (reentrega del evento)", () => {
    const delivery = assignedTo(ana);
    must(delivery.cancel("ORDER_CANCELLED", later(2)));
    must(delivery.cancel("ORDER_CANCELLED", later(3)));
    expect(delivery.pullPendingEvents()).toMatchObject([{ fromStatus: "ASSIGNED", toStatus: "CANCELLED", actor: { type: "system" } }]);
  });
});
