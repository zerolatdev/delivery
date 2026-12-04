import type { OrderAction, OrderReasonCode, Vertical } from "@delivery/shared";
import { type Brand, err, type GeoPoint, type Money, ok, type Result } from "../../../shared-kernel/index.js";
import type { OrderTimelineEntry } from "./order-events.js";
import { createOrderLine, type InvalidOrder, invalidOrder, type OrderLine, type OrderLineInput } from "./order-line.js";
import { type OrderPricing, priceOrder } from "./order-pricing.js";
import type { Actor, OrderActorType, OrderCommand, OrderStatus } from "./order-status.js";
import { allowedActions, type OrderTransitionError, transition } from "./order-transitions.js";

export type OrderId = Brand<string, "OrderId">;

/** Copia de la dirección al confirmar: no cambia si el cliente la edita o la borra. */
export interface DeliveryAddress {
  readonly label: string;
  readonly location: GeoPoint;
  readonly reference: string;
  readonly street: string | null;
  readonly neighborhood: string | null;
}

export interface OrderState {
  readonly id: OrderId;
  readonly customerId: string;
  readonly storeId: string;
  readonly storeName: string;
  readonly vertical: Vertical;
  readonly lines: readonly OrderLine[];
  readonly pricing: OrderPricing;
  readonly paymentMethod: "cash";
  readonly cashChangeFor: Money | null;
  readonly deliveryAddress: DeliveryAddress;
  readonly customerNote: string | null;
  readonly status: OrderStatus;
  /** Número del último evento de la línea de tiempo; control de concurrencia optimista. */
  readonly seq: number;
  readonly merchantResponseDueAt: Date | null;
  readonly estimatedReadyAt: Date | null;
  readonly createdAt: Date;
}

export interface PlaceOrderInput {
  readonly id: OrderId;
  readonly customerId: string;
  readonly storeId: string;
  readonly storeName: string;
  readonly vertical: Vertical;
  readonly lines: readonly OrderLineInput[];
  /** Cotizada por coverage según la distancia comercio → dirección. */
  readonly deliveryFee: Money;
  readonly cashChangeFor: Money | null;
  readonly deliveryAddress: DeliveryAddress;
  readonly customerNote: string | null;
  /** Plazo para que el comercio responda (P6: 5 min, configurable). */
  readonly merchantResponseMinutes: number;
}

const MINUTE = 60_000;
const addMinutes = (date: Date, minutes: number) => new Date(date.getTime() + minutes * MINUTE);

/** Raíz del agregado. El estado solo cambia por `apply`, que pasa por la tabla de transiciones. */
export class Order {
  private pending: OrderTimelineEntry[] = [];

  private constructor(private current: OrderState) {}

  static place(input: PlaceOrderInput, now: Date): Result<Order, InvalidOrder> {
    if (input.lines.length < 1 || input.lines.length > 30) return err(invalidOrder("El pedido lleva de 1 a 30 líneas"));
    const lines: OrderLine[] = [];
    for (const line of input.lines) {
      const created = createOrderLine(line);
      if (!created.ok) return created;
      lines.push(created.value);
    }
    const pricing = priceOrder(lines, input.deliveryFee);
    if (input.cashChangeFor && input.cashChangeFor.isLessThan(pricing.total)) {
      return err(invalidOrder("El monto con el que paga debe cubrir el total"));
    }
    const customerNote = input.customerNote?.trim() || null;
    if (customerNote && customerNote.length > 280) return err(invalidOrder("Nota: hasta 280 caracteres"));

    const { id, customerId, storeId, storeName, vertical, cashChangeFor, deliveryAddress } = input;
    const order = new Order({
      id,
      customerId,
      storeId,
      storeName,
      vertical,
      cashChangeFor,
      deliveryAddress,
      lines,
      pricing,
      paymentMethod: "cash",
      customerNote,
      status: "PLACED",
      seq: 1,
      merchantResponseDueAt: addMinutes(now, input.merchantResponseMinutes),
      estimatedReadyAt: null,
      createdAt: now,
    });
    order.pending.push({
      seq: 1,
      type: "place",
      fromStatus: null,
      toStatus: "PLACED",
      actor: { type: "customer", id: input.customerId },
      reasonCode: null,
      note: null,
      payload: {},
      occurredAt: now,
    });
    return ok(order);
  }

  /** Rehidrata desde la persistencia; no genera eventos. */
  static restore(state: OrderState): Order {
    return new Order(state);
  }

  get state(): OrderState {
    return this.current;
  }

  apply(actor: Actor, command: OrderCommand, now: Date): Result<void, OrderTransitionError> {
    const { status, merchantResponseDueAt, pricing } = this.current;
    const outcome = transition({ status, merchantResponseDueAt, totalCents: pricing.total.cents }, actor, command, now);
    if (!outcome.ok) return outcome;

    const { type, ...details } = command;
    const { reasonCode = null, note = null, ...payload } = details as {
      reasonCode?: OrderReasonCode;
      note?: string;
    } & Record<string, unknown>;
    const seq = this.current.seq + 1;
    const estimatedReadyAt =
      command.type === "merchant.accept" || command.type === "merchant.update_eta"
        ? addMinutes(now, command.prepMinutes)
        : this.current.estimatedReadyAt;

    this.current = { ...this.current, status: outcome.value.to, seq, estimatedReadyAt };
    this.pending.push({
      seq,
      type,
      fromStatus: status,
      toStatus: outcome.value.to,
      actor,
      reasonCode: type === "system.merchant_timeout" ? "MERCHANT_TIMEOUT" : reasonCode,
      note: note?.trim() || null,
      payload,
      occurredAt: now,
    });
    return ok(undefined);
  }

  allowedActionsFor(actorType: OrderActorType): OrderAction[] {
    return allowedActions(this.current.status, actorType);
  }

  /** Eventos aún no persistidos; el repositorio los guarda en la misma transacción y vacía la lista. */
  pullPendingEvents(): OrderTimelineEntry[] {
    const events = this.pending;
    this.pending = [];
    return events;
  }
}
