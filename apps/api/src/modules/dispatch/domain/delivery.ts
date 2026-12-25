import type { GeoPoint, Money, Result } from "../../../shared-kernel/index.js";
import { err, ok } from "../../../shared-kernel/index.js";
import { canTransition, type DeliveryStatus } from "./delivery-status.js";
import { alreadyAssigned, type DeliveryError, deliveryNotFound, transitionNotAllowed } from "./errors.js";

export type DeliveryActorType = "courier" | "system" | "admin";

/** Fila de `delivery_events` (solo inserción): qué pasó, quién y por qué. */
export interface DeliveryTimelineEntry {
  readonly fromStatus: DeliveryStatus | null;
  readonly toStatus: DeliveryStatus;
  readonly actor: { readonly type: DeliveryActorType; readonly id: string | null };
  readonly reasonCode: string | null;
  readonly note: string | null;
  readonly occurredAt: Date;
}

export interface Dropoff {
  readonly location: GeoPoint;
  readonly reference: string;
  readonly street: string | null;
  readonly neighborhood: string | null;
}

export interface DeliveryState {
  readonly id: string;
  readonly orderId: string;
  readonly customerId: string;
  readonly merchantName: string;
  readonly pickup: GeoPoint;
  readonly dropoff: Dropoff;
  readonly cashToCollect: Money;
  /** Lo que el repartidor paga al local al recoger; `null` en entregas anteriores a finance. */
  readonly merchantPayout: Money | null;
  readonly status: DeliveryStatus;
  readonly courierId: string | null;
  /** Sube 1 por transición. El repositorio escribe solo si en la base sigue `version - eventos pendientes`. */
  readonly version: number;
  readonly openedAt: Date;
  readonly assignedAt: Date | null;
  readonly pickedUpAt: Date | null;
}

export type OpenDeliveryInput = Pick<
  DeliveryState,
  "id" | "orderId" | "customerId" | "merchantName" | "pickup" | "dropoff" | "cashToCollect" | "merchantPayout"
>;

type Reason = { readonly reasonCode: string; readonly note?: string | undefined };

/** Raíz del agregado. El estado solo cambia por `move`, que valida contra la tabla de transiciones. */
export class Delivery {
  private pending: DeliveryTimelineEntry[] = [];

  private constructor(private current: DeliveryState) {}

  /** Se abre cuando el comercio acepta el pedido (D9). */
  static open(input: OpenDeliveryInput, now: Date): Delivery {
    const delivery = new Delivery({
      ...input,
      status: "OPEN",
      courierId: null,
      version: 1,
      openedAt: now,
      assignedAt: null,
      pickedUpAt: null,
    });
    delivery.record(null, "OPEN", { type: "system", id: null }, null, now);
    return delivery;
  }

  /** Rehidrata desde la persistencia; no genera eventos. */
  static restore(state: DeliveryState): Delivery {
    return new Delivery(state);
  }

  get state(): DeliveryState {
    return this.current;
  }

  /** "Primero que acepta" (D9): si ya no está abierta, otro la tomó. */
  accept(courierId: string, now: Date): Result<void, DeliveryError> {
    if (this.current.status !== "OPEN") {
      return err(this.current.status === "CANCELLED" ? transitionNotAllowed("CANCELLED", "ASSIGNED") : alreadyAssigned());
    }
    return this.move("ASSIGNED", { type: "courier", id: courierId }, null, now, { courierId, assignedAt: now });
  }

  /** El repartidor la suelta antes del retiro; vuelve a quedar abierta para los demás. */
  release(courierId: string, reason: Reason, now: Date): Result<void, DeliveryError> {
    if (!this.isAssignedTo(courierId)) return err(deliveryNotFound());
    return this.move("OPEN", { type: "courier", id: courierId }, reason, now, { courierId: null, assignedAt: null });
  }

  confirmPickup(courierId: string, now: Date): Result<void, DeliveryError> {
    if (!this.isAssignedTo(courierId)) return err(deliveryNotFound());
    return this.move("PICKED_UP", { type: "courier", id: courierId }, null, now, { pickedUpAt: now });
  }

  complete(courierId: string, now: Date): Result<void, DeliveryError> {
    if (!this.isAssignedTo(courierId)) return err(deliveryNotFound());
    return this.move("DELIVERED", { type: "courier", id: courierId }, null, now);
  }

  fail(courierId: string, reason: Reason, now: Date): Result<void, DeliveryError> {
    if (!this.isAssignedTo(courierId)) return err(deliveryNotFound());
    return this.move("FAILED", { type: "courier", id: courierId }, reason, now);
  }

  /** El pedido se canceló o fue rechazado. Ya cancelada = sin efecto (reentrega del evento). */
  cancel(reasonCode: string, now: Date): Result<void, DeliveryError> {
    if (this.current.status === "CANCELLED") return ok(undefined);
    return this.move("CANCELLED", { type: "system", id: null }, { reasonCode }, now);
  }

  /** Eventos aún no persistidos; el repositorio los guarda en la misma transacción y vacía la lista. */
  pullPendingEvents(): DeliveryTimelineEntry[] {
    const events = this.pending;
    this.pending = [];
    return events;
  }

  private isAssignedTo(courierId: string): boolean {
    return this.current.courierId === courierId;
  }

  private move(
    to: DeliveryStatus,
    actor: DeliveryTimelineEntry["actor"],
    reason: Reason | null,
    now: Date,
    changes: Partial<DeliveryState> = {},
  ): Result<void, DeliveryError> {
    const from = this.current.status;
    if (!canTransition(from, to)) return err(transitionNotAllowed(from, to));
    this.current = { ...this.current, ...changes, status: to, version: this.current.version + 1 };
    this.record(from, to, actor, reason, now);
    return ok(undefined);
  }

  private record(
    from: DeliveryStatus | null,
    to: DeliveryStatus,
    actor: DeliveryTimelineEntry["actor"],
    reason: Reason | null,
    now: Date,
  ): void {
    this.pending.push({
      fromStatus: from,
      toStatus: to,
      actor,
      reasonCode: reason?.reasonCode ?? null,
      note: reason?.note?.trim() || null,
      occurredAt: now,
    });
  }
}
