import type { OrderDto, OrderReasonCode, OrderStatus } from "@delivery/shared";
import type { MessageKey } from "@/shared/lib/i18n/es";

/** Pasos que ve el cliente, en orden. */
const STEPS: readonly { status: OrderStatus; label: MessageKey }[] = [
  { status: "PLACED", label: "orders.step.placed" },
  { status: "ACCEPTED", label: "orders.step.accepted" },
  { status: "READY_FOR_PICKUP", label: "orders.step.ready" },
  { status: "PICKED_UP", label: "orders.step.pickedUp" },
  { status: "DELIVERED", label: "orders.step.delivered" },
];

const HEADLINE: Record<OrderStatus, MessageKey> = {
  PLACED: "orders.headline.placed",
  ACCEPTED: "orders.headline.accepted",
  READY_FOR_PICKUP: "orders.headline.ready",
  PICKED_UP: "orders.headline.pickedUp",
  DELIVERED: "orders.headline.delivered",
  DELIVERY_FAILED: "orders.headline.deliveryFailed",
  REJECTED: "orders.headline.rejected",
  CANCELLED: "orders.headline.cancelled",
};

const REASON: Partial<Record<OrderReasonCode, MessageKey>> = {
  TOO_BUSY: "orders.reason.tooBusy",
  OUT_OF_STOCK: "orders.reason.outOfStock",
  CLOSING_SOON: "orders.reason.closingSoon",
  STORE_ISSUE: "orders.reason.storeIssue",
  MERCHANT_TIMEOUT: "orders.reason.merchantTimeout",
  CHANGED_MIND: "orders.reason.byCustomer",
  ORDERED_BY_MISTAKE: "orders.reason.byCustomer",
  TAKING_TOO_LONG: "orders.reason.byCustomer",
  NO_ANSWER: "orders.reason.noAnswer",
  WRONG_ADDRESS: "orders.reason.wrongAddress",
  CUSTOMER_REFUSED: "orders.reason.customerRefused",
};

export interface OrderStep {
  label: MessageKey;
  done: boolean;
  /** Hora ISO en que se alcanzó, si ya pasó. */
  at: string | null;
}

export interface OrderProgress {
  headline: MessageKey;
  /** Pedido cerrado sin entregar (rechazado, cancelado o fallido). */
  closed: boolean;
  steps: OrderStep[];
  /** Motivo del cierre, si el evento lo trae. */
  reason: MessageKey | null;
}

export function orderProgress(order: Pick<OrderDto, "status" | "timeline">): OrderProgress {
  const reachedAt = (status: OrderStatus) => order.timeline.find((e) => e.toStatus === status)?.occurredAt ?? null;
  const times = STEPS.map(({ status }) => reachedAt(status));
  // Un paso puede saltarse (retirado sin que el comercio marcara «listo»): cuenta como hecho si hay uno posterior.
  const lastReached = times.findLastIndex((at) => at !== null);
  const steps = STEPS.map(({ label }, i) => ({ label, at: times[i] ?? null, done: i <= lastReached }));
  const closed = order.status === "REJECTED" || order.status === "CANCELLED" || order.status === "DELIVERY_FAILED";
  const last = [...order.timeline].reverse().find((e) => e.toStatus === order.status);
  const reasonCode = closed ? last?.reasonCode : null;
  return { headline: HEADLINE[order.status], closed, steps, reason: reasonCode ? (REASON[reasonCode] ?? null) : null };
}

/** «12:05» en la hora local del teléfono. */
export function clockTime(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}
