import type { MoneyDto, OrderDto, OrderListResponse, OrderPricingDto, PricedLineDto } from "@delivery/shared";
import type { OrderPage } from "../../application/list-orders/list-orders.handler.js";
import type { Money } from "../../../../shared-kernel/index.js";
import type { OrderTimelineEntry } from "../../domain/order-events.js";
import type { OrderLine } from "../../domain/order-line.js";
import type { OrderPricing } from "../../domain/order-pricing.js";
import type { OrderActorType } from "../../domain/order-status.js";
import type { Order } from "../../domain/order.js";

export const toMoneyDto = (money: Money): MoneyDto => ({ cents: money.cents, currency: money.currency });

export const toPricedLineDto = (line: OrderLine): PricedLineDto => ({
  productId: line.productId,
  name: line.name,
  unitPrice: toMoneyDto(line.unitPrice),
  options: line.options.map((o) => ({ optionId: o.optionId, name: o.name, priceDelta: toMoneyDto(o.priceDelta) })),
  quantity: line.quantity,
  lineTotal: toMoneyDto(line.lineTotal),
  note: line.note,
});

export const toPricingDto = (p: OrderPricing): OrderPricingDto => ({
  subtotal: toMoneyDto(p.subtotal),
  deliveryFee: toMoneyDto(p.deliveryFee),
  serviceFee: toMoneyDto(p.serviceFee),
  discount: toMoneyDto(p.discount),
  total: toMoneyDto(p.total),
});

const iso = (d: Date | null) => d && d.toISOString();

/** Pedido completo para el actor que consulta (las acciones permitidas dependen de quién mira). */
export function toOrderDto(order: Order, timeline: readonly OrderTimelineEntry[], viewer: OrderActorType): OrderDto {
  const s = order.state;
  return {
    id: s.id,
    storeId: s.storeId,
    storeName: s.storeName,
    status: s.status,
    lines: s.lines.map(toPricedLineDto),
    pricing: toPricingDto(s.pricing),
    paymentMethod: s.paymentMethod,
    cashChangeFor: s.cashChangeFor && toMoneyDto(s.cashChangeFor),
    deliveryAddress: {
      label: s.deliveryAddress.label,
      location: { lat: s.deliveryAddress.location.lat, lng: s.deliveryAddress.location.lng },
      reference: s.deliveryAddress.reference,
      street: s.deliveryAddress.street,
      neighborhood: s.deliveryAddress.neighborhood,
    },
    customerNote: s.customerNote,
    merchantResponseDueAt: iso(s.merchantResponseDueAt),
    estimatedReadyAt: iso(s.estimatedReadyAt),
    createdAt: s.createdAt.toISOString(),
    timeline: timeline.map((e) => ({
      seq: e.seq,
      type: e.type,
      fromStatus: e.fromStatus,
      toStatus: e.toStatus,
      actorType: e.actor.type,
      reasonCode: e.reasonCode,
      // La nota de un admin es interna (motivos, acuerdos): cliente y comercio no la ven.
      note: e.actor.type === "admin" && viewer !== "admin" ? null : e.note,
      occurredAt: e.occurredAt.toISOString(),
    })),
    allowedActions: order.allowedActionsFor(viewer),
  };
}

export const toOrderListResponse = (page: OrderPage): OrderListResponse => ({
  orders: page.orders.map((o) => ({
    id: o.id,
    storeId: o.storeId,
    storeName: o.storeName,
    status: o.status,
    createdAt: o.createdAt.toISOString(),
    total: { cents: o.totalCents, currency: "USD" },
    itemCount: o.itemCount,
  })),
  nextCursor: page.nextCursor,
});
