import type { OrderAction } from "@delivery/shared";
import { type DomainError, domainError, err, ok, type Result } from "../../../shared-kernel/index.js";
import {
  type Actor,
  isTerminal,
  type OrderActorType,
  type OrderCommand,
  type OrderCommandType,
  type OrderStatus,
} from "./order-status.js";

/** Lo que la tabla necesita saber del pedido para decidir. */
export interface OrderView {
  readonly status: OrderStatus;
  readonly merchantResponseDueAt: Date | null;
  readonly totalCents: number;
}

export type OrderTransitionError =
  | DomainError<"ORDER_CLOSED">
  | DomainError<"ORDER_TRANSITION_NOT_ALLOWED">
  | DomainError<"FORBIDDEN">
  | GuardFailure;

export type GuardFailure =
  | DomainError<"PREP_TIME_OUT_OF_RANGE">
  | DomainError<"NOTE_REQUIRED">
  | DomainError<"MERCHANT_RESPONSE_EXPIRED">
  | DomainError<"MERCHANT_RESPONSE_NOT_DUE">
  | DomainError<"CASH_AMOUNT_MISMATCH">;

type CommandOf<T extends OrderCommandType> = Extract<OrderCommand, { type: T }>;
type Guard<C extends OrderCommand> = (order: OrderView, command: C, now: Date) => GuardFailure | null;

interface Row<T extends OrderCommandType = OrderCommandType> {
  readonly from: readonly OrderStatus[];
  readonly event: T;
  /** `null` = anotación: queda en la línea de tiempo sin cambiar el estado. */
  readonly to: OrderStatus | null | ((command: CommandOf<T>) => OrderStatus);
  readonly actors: readonly OrderActorType[];
  readonly guard?: Guard<CommandOf<T>>;
}

const row = <T extends OrderCommandType>(r: Row<T>): Row => r as unknown as Row;

const prepTimeInRange: Guard<CommandOf<"merchant.accept" | "merchant.update_eta">> = (_o, c) =>
  Number.isInteger(c.prepMinutes) && c.prepMinutes >= 5 && c.prepMinutes <= 120
    ? null
    : domainError("invalid", "PREP_TIME_OUT_OF_RANGE", "Tiempo de preparación: 5-120 minutos");

const beforeResponseDeadline: Guard<OrderCommand> = (o, _c, now) =>
  o.merchantResponseDueAt === null || now < o.merchantResponseDueAt
    ? null
    : domainError("rule_violation", "MERCHANT_RESPONSE_EXPIRED", "Venció el plazo para responder el pedido");

const responseDeadlinePassed: Guard<CommandOf<"system.merchant_timeout">> = (o, _c, now) =>
  o.merchantResponseDueAt !== null && now >= o.merchantResponseDueAt
    ? null
    : domainError("rule_violation", "MERCHANT_RESPONSE_NOT_DUE", "El plazo del comercio aún no vence");

const noteRequired: Guard<CommandOf<"admin.cancel" | "admin.resolve_failure">> = (_o, c) =>
  c.note.trim().length > 0 ? null : domainError("invalid", "NOTE_REQUIRED", "La nota es obligatoria");

/** En efectivo el repartidor declara lo cobrado y debe coincidir con el total. */
const cashMatchesTotal: Guard<CommandOf<"courier.confirm_delivery">> = (o, c) =>
  c.cashCollectedCents === o.totalCents
    ? null
    : domainError("rule_violation", "CASH_AMOUNT_MISMATCH", "El efectivo cobrado no coincide con el total");

const both = <C extends OrderCommand>(a: Guard<C>, b: Guard<C>): Guard<C> => (o, c, now) => a(o, c, now) ?? b(o, c, now);

/**
 * Fuente única de la máquina de estados del pedido (regla 12). El cliente solo cancela en PLACED (D7).
 * Pagos online agregarán AWAITING_PAYMENT y filas nuevas sin tocar las existentes.
 */
export const ORDER_TRANSITIONS: readonly Row[] = [
  row({ from: ["PLACED"], event: "merchant.accept", to: "ACCEPTED", actors: ["merchant"], guard: both<CommandOf<"merchant.accept">>(prepTimeInRange, beforeResponseDeadline) }),
  row({ from: ["PLACED"], event: "merchant.reject", to: "REJECTED", actors: ["merchant"] }),
  row({ from: ["PLACED"], event: "customer.cancel", to: "CANCELLED", actors: ["customer"] }),
  row({ from: ["PLACED"], event: "system.merchant_timeout", to: "CANCELLED", actors: ["system"], guard: responseDeadlinePassed }),
  row({ from: ["ACCEPTED"], event: "merchant.mark_ready", to: "READY_FOR_PICKUP", actors: ["merchant"] }),
  row({ from: ["ACCEPTED"], event: "merchant.cancel", to: "CANCELLED", actors: ["merchant"] }),
  row({ from: ["ACCEPTED"], event: "merchant.update_eta", to: null, actors: ["merchant"], guard: prepTimeInRange }),
  row({ from: ["ACCEPTED", "READY_FOR_PICKUP"], event: "admin.cancel", to: "CANCELLED", actors: ["admin"], guard: noteRequired }),
  // «Listo» es un aviso del comercio, no un candado: si lo olvida, el repartidor con el pedido en mano no se queda atascado.
  row({ from: ["ACCEPTED", "READY_FOR_PICKUP"], event: "courier.confirm_pickup", to: "PICKED_UP", actors: ["courier"] }),
  row({ from: ["PICKED_UP"], event: "courier.confirm_delivery", to: "DELIVERED", actors: ["courier"], guard: cashMatchesTotal }),
  row({ from: ["PICKED_UP"], event: "courier.report_failure", to: "DELIVERY_FAILED", actors: ["courier"] }),
  row<"admin.resolve_failure">({
    from: ["DELIVERY_FAILED"],
    event: "admin.resolve_failure",
    to: (c) => c.resolution,
    actors: ["admin"],
    guard: noteRequired,
  }),
  row({ from: ["ACCEPTED", "READY_FOR_PICKUP"], event: "dispatch.courier_assigned", to: null, actors: ["system"] }),
  row({ from: ["ACCEPTED", "READY_FOR_PICKUP"], event: "dispatch.courier_unassigned", to: null, actors: ["system"] }),
];

export interface TransitionOutcome {
  readonly to: OrderStatus;
  readonly statusChanged: boolean;
}

const findRow = (status: OrderStatus, event: OrderCommandType) =>
  ORDER_TRANSITIONS.find((r) => r.event === event && r.from.includes(status));

/** Decide la transición: 1) terminal, 2) sin fila, 3) actor no listado, 4) guard. */
export function transition(
  order: OrderView,
  actor: Actor,
  command: OrderCommand,
  now: Date,
): Result<TransitionOutcome, OrderTransitionError> {
  if (isTerminal(order.status)) {
    return err(domainError("conflict", "ORDER_CLOSED", `El pedido ya terminó (${order.status})`));
  }
  const r = findRow(order.status, command.type);
  if (!r) {
    return err(
      domainError("conflict", "ORDER_TRANSITION_NOT_ALLOWED", `${command.type} no está permitido en ${order.status}`),
    );
  }
  if (!r.actors.includes(actor.type)) {
    return err(domainError("forbidden", "FORBIDDEN", `${actor.type} no puede ejecutar ${command.type}`));
  }
  const failure = r.guard?.(order, command, now);
  if (failure) return err(failure);
  const to = r.to === null ? order.status : typeof r.to === "function" ? r.to(command) : r.to;
  return ok({ to, statusChanged: r.to !== null });
}

const ACTION_EVENTS: Readonly<Record<OrderAction, OrderCommandType>> = {
  cancel: "customer.cancel",
  accept: "merchant.accept",
  reject: "merchant.reject",
  mark_ready: "merchant.mark_ready",
  merchant_cancel: "merchant.cancel",
  confirm_pickup: "courier.confirm_pickup",
  confirm_delivery: "courier.confirm_delivery",
  report_failure: "courier.report_failure",
};

/** Acciones que la app muestra al actor; derivadas de la tabla (sin guards: el servidor los valida al ejecutar). */
export function allowedActions(status: OrderStatus, actorType: OrderActorType): OrderAction[] {
  if (isTerminal(status)) return [];
  return (Object.keys(ACTION_EVENTS) as OrderAction[]).filter((action) =>
    findRow(status, ACTION_EVENTS[action])?.actors.includes(actorType),
  );
}
