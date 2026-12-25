import type { OrderEventType, OrderReasonCode } from "@delivery/shared";
import type { DomainEvent } from "../../../shared-kernel/index.js";
import type { Actor, OrderStatus } from "./order-status.js";

/** Fila de `order_events` (solo inserción): prueba de qué pasó, quién y por qué. */
export interface OrderTimelineEntry {
  readonly seq: number;
  readonly type: OrderEventType;
  readonly fromStatus: OrderStatus | null;
  readonly toStatus: OrderStatus;
  readonly actor: Actor;
  readonly reasonCode: OrderReasonCode | null;
  readonly note: string | null;
  /** Datos propios del comando (prepMinutes, cashCollectedCents, courierId…). Sin datos personales. */
  readonly payload: Readonly<Record<string, unknown>>;
  readonly occurredAt: Date;
}

const FACTS: Readonly<Record<OrderStatus, `orders.${string}`>> = {
  PLACED: "orders.placed",
  ACCEPTED: "orders.accepted",
  READY_FOR_PICKUP: "orders.ready_for_pickup",
  PICKED_UP: "orders.picked_up",
  DELIVERED: "orders.delivered",
  DELIVERY_FAILED: "orders.delivery_failed",
  REJECTED: "orders.rejected",
  CANCELLED: "orders.cancelled",
};

interface OrderRef {
  readonly id: string;
  readonly storeId: string;
  readonly customerId: string;
  readonly totalCents: number;
}

/** Sobre del outbox para cada cambio de estado; las anotaciones (sin cambio) no se publican. */
export function toDomainEvent(order: OrderRef, entry: OrderTimelineEntry): DomainEvent | null {
  if (entry.fromStatus === entry.toStatus) return null;
  return {
    type: FACTS[entry.toStatus],
    version: 1,
    aggregateType: "order",
    aggregateId: order.id,
    occurredAt: entry.occurredAt,
    payload: {
      orderId: order.id,
      storeId: order.storeId,
      customerId: order.customerId,
      seq: entry.seq,
      fromStatus: entry.fromStatus,
      status: entry.toStatus,
      actorType: entry.actor.type,
      courierId: entry.actor.type === "courier" ? entry.actor.id : null,
      reasonCode: entry.reasonCode,
      foodCostPaidBy: entry.payload.foodCostPaidBy ?? null,
      totalCents: order.totalCents,
      occurredAt: entry.occurredAt.toISOString(),
    },
  };
}
