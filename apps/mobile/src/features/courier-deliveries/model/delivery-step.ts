import type { ActiveDelivery } from "@delivery/shared";
import type { MessageKey } from "@/shared/lib/i18n/es";
import type { OutboxEntry } from "@/shared/lib/outbox/outbox-store";

/** Acciones del repartidor que viajan por la cola offline. */
export const PICKUP = "courier.pickup";
export const DELIVER = "courier.deliver";
export const FAILURE = "courier.failure";

export interface DeliveryStep {
  /** `closed`: el repartidor ya terminó; falta que el servidor lo sepa. */
  phase: "pickup" | "dropoff" | "closed";
  /** Hay acciones de esta entrega que aún no llegan al servidor. */
  unsent: boolean;
  /** El servidor rechazó una acción: hay que resolverla antes de seguir. */
  blocked: boolean;
}

/** Dónde va la entrega para el repartidor: el estado del servidor más lo que ya hizo sin señal. */
export function deliveryStep(delivery: Pick<ActiveDelivery, "id" | "status">, entries: readonly OutboxEntry[]): DeliveryStep {
  const own = entries.filter((e) => e.subjectId === delivery.id);
  const fromServer = delivery.status === "PICKED_UP" ? "dropoff" : "pickup";
  const unsent = own.length > 0;
  if (own.some((e) => e.state === "needs_attention")) return { phase: fromServer, unsent, blocked: true };
  const has = (...kinds: string[]) => own.some((e) => kinds.includes(e.kind));
  const phase = has(DELIVER, FAILURE) ? "closed" : has(PICKUP) ? "dropoff" : fromServer;
  return { phase, unsent, blocked: false };
}

/** Cuántas acciones esperan señal; 0 mientras el primer envío va en curso. */
export function waitingCount(entries: readonly OutboxEntry[]): number {
  const pending = entries.filter((e) => e.state === "pending");
  return pending.some((e) => e.attempts > 0) ? pending.length : 0;
}

export interface QueueIssue {
  id: string;
  message: MessageKey;
}

export function queueIssues(entries: readonly OutboxEntry[]): QueueIssue[] {
  return entries.filter((e) => e.state === "needs_attention").map((e) => ({ id: e.id, message: issueMessage(e) }));
}

function issueMessage({ kind, lastError }: OutboxEntry): MessageKey {
  switch (lastError) {
    case "ORDER_TRANSITION_NOT_ALLOWED":
    case "ORDER_CLOSED":
    case "DELIVERY_TRANSITION_NOT_ALLOWED":
    case "DELIVERY_NOT_FOUND":
      // Pudo haber pagado al local sin saber que el pedido ya no iba.
      return kind === PICKUP ? "courier.queue.issue.pickupClosed" : "courier.queue.issue.closed";
    case "CASH_AMOUNT_MISMATCH":
      return "courier.queue.issue.cash";
    default:
      return "courier.queue.issue.unexpected";
  }
}
