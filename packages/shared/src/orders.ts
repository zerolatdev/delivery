import { z } from "zod";
import { geoPointSchema } from "./coverage";
import { moneySchema } from "./money";

// ── Estados, eventos y actores ───────────────────────────────────────────

/** MVP con pago en efectivo. Terminales: DELIVERED, REJECTED, CANCELLED. */
export const ORDER_STATUSES = [
  "PLACED",
  "ACCEPTED",
  "READY_FOR_PICKUP",
  "PICKED_UP",
  "DELIVERED",
  "DELIVERY_FAILED",
  "REJECTED",
  "CANCELLED",
] as const;
export const orderStatusSchema = z.enum(ORDER_STATUSES);
export type OrderStatus = z.infer<typeof orderStatusSchema>;

/** Hechos de la línea de tiempo (`order_events`). Las anotaciones no cambian el estado. */
export const ORDER_EVENT_TYPES = [
  "place",
  "merchant.accept",
  "merchant.reject",
  "customer.cancel",
  "system.merchant_timeout",
  "merchant.mark_ready",
  "merchant.cancel",
  "merchant.update_eta",
  "admin.cancel",
  "courier.confirm_pickup",
  "courier.confirm_delivery",
  "courier.report_failure",
  "admin.resolve_failure",
  "dispatch.courier_assigned",
  "dispatch.courier_unassigned",
] as const;
export const orderEventTypeSchema = z.enum(ORDER_EVENT_TYPES);
export type OrderEventType = z.infer<typeof orderEventTypeSchema>;

export const ORDER_ACTOR_TYPES = ["customer", "merchant", "courier", "admin", "system"] as const;
export const orderActorTypeSchema = z.enum(ORDER_ACTOR_TYPES);
export type OrderActorType = z.infer<typeof orderActorTypeSchema>;

/**
 * Acciones que el usuario que consulta puede ejecutar ahora; las calcula el API desde la tabla de
 * transiciones para que la app no duplique la máquina de estados.
 */
export const ORDER_ACTIONS = [
  "cancel",
  "accept",
  "reject",
  "mark_ready",
  "merchant_cancel",
  "confirm_pickup",
  "confirm_delivery",
  "report_failure",
] as const;
export const orderActionSchema = z.enum(ORDER_ACTIONS);
export type OrderAction = z.infer<typeof orderActionSchema>;

// ── Motivos ──────────────────────────────────────────────────────────────

/** El cliente solo cancela mientras el pedido está en PLACED (decisión D7). */
export const customerCancelReasonSchema = z.enum(["CHANGED_MIND", "ORDERED_BY_MISTAKE", "TAKING_TOO_LONG", "OTHER"]);
export const rejectReasonSchema = z.enum(["TOO_BUSY", "OUT_OF_STOCK", "CLOSING_SOON", "OTHER"]);
/** Después de aceptar, el comercio solo cancela por estas causas. */
export const merchantCancelReasonSchema = z.enum(["OUT_OF_STOCK", "STORE_ISSUE"]);
export const adminCancelReasonSchema = z.enum(["CUSTOMER_REQUEST", "STORE_REQUEST", "SUSPECTED_FRAUD", "OTHER"]);
export const deliveryFailureReasonSchema = z.enum(["NO_ANSWER", "WRONG_ADDRESS", "CUSTOMER_REFUSED", "OTHER"]);

/** Cualquier motivo que puede aparecer en la línea de tiempo (incluye el plazo vencido del sistema). */
export const orderReasonCodeSchema = z.union([
  customerCancelReasonSchema,
  rejectReasonSchema,
  merchantCancelReasonSchema,
  adminCancelReasonSchema,
  deliveryFailureReasonSchema,
  z.literal("MERCHANT_TIMEOUT"),
]);
export type OrderReasonCode = z.infer<typeof orderReasonCodeSchema>;

const note = z.string().trim().min(1).max(280);

// ── Checkout ─────────────────────────────────────────────────────────────

export const checkoutLineSchema = z.object({
  productId: z.uuid(),
  quantity: z.int().min(1).max(50),
  optionIds: z.array(z.uuid()).max(30),
  note: z.string().trim().max(140).optional(),
});
export type CheckoutLine = z.infer<typeof checkoutLineSchema>;

/** POST /v1/checkout/quote: cotiza sin crear el pedido. */
export const checkoutQuoteRequestSchema = z.object({
  storeId: z.uuid(),
  addressId: z.uuid(),
  lines: z.array(checkoutLineSchema).min(1).max(30),
});
export type CheckoutQuoteRequest = z.infer<typeof checkoutQuoteRequestSchema>;

export const orderPricingSchema = z.object({
  subtotal: moneySchema,
  deliveryFee: moneySchema,
  serviceFee: moneySchema,
  discount: moneySchema,
  total: moneySchema,
});
export type OrderPricingDto = z.infer<typeof orderPricingSchema>;

export const pricedOptionSchema = z.object({ optionId: z.uuid(), name: z.string(), priceDelta: moneySchema });
export const pricedLineSchema = z.object({
  productId: z.uuid(),
  name: z.string(),
  unitPrice: moneySchema,
  options: z.array(pricedOptionSchema),
  quantity: z.int(),
  lineTotal: moneySchema,
  note: z.string().nullable(),
});
export type PricedLineDto = z.infer<typeof pricedLineSchema>;

/** Problemas que impiden confirmar; la app los muestra junto a la línea (`lineIndex`) o arriba (`null`). */
export const CHECKOUT_ISSUE_CODES = [
  "PRODUCT_NOT_FOUND",
  "PRODUCT_UNAVAILABLE",
  "OPTION_UNAVAILABLE",
  "INVALID_OPTION_SELECTION",
  "STORE_CLOSED",
  "BELOW_MINIMUM_ORDER",
  "OUTSIDE_SERVICE_AREA",
] as const;
export const checkoutIssueSchema = z.object({
  lineIndex: z.int().nonnegative().nullable(),
  code: z.enum(CHECKOUT_ISSUE_CODES),
  message: z.string(),
});
export type CheckoutIssue = z.infer<typeof checkoutIssueSchema>;

export const checkoutQuoteResponseSchema = z.object({
  lines: z.array(pricedLineSchema),
  /** `null` si alguna línea es inválida o la dirección queda fuera de cobertura. */
  pricing: orderPricingSchema.nullable(),
  menuVersion: z.int().nonnegative(),
  issues: z.array(checkoutIssueSchema),
});
export type CheckoutQuoteResponse = z.infer<typeof checkoutQuoteResponseSchema>;

/**
 * POST /v1/orders (con cabecera Idempotency-Key). `expectedTotal` es el total que el cliente vio;
 * si al confirmar el precio cambió, el API responde 409 PRICE_CHANGED y la app vuelve a cotizar.
 */
export const placeOrderRequestSchema = checkoutQuoteRequestSchema
  .extend({
    paymentMethod: z.literal("cash"),
    /** «Pago con»: para que el repartidor lleve cambio. Opcional y sin tope (P7). */
    cashChangeFor: moneySchema.nullable().optional(),
    expectedTotal: moneySchema,
    customerNote: note.optional(),
  })
  .refine((body) => body.cashChangeFor == null || body.cashChangeFor.cents >= body.expectedTotal.cents, {
    message: "El monto con el que paga debe cubrir el total",
    path: ["cashChangeFor"],
  });
export type PlaceOrderRequest = z.infer<typeof placeOrderRequestSchema>;

// ── Pedido ───────────────────────────────────────────────────────────────

/** Copia de la dirección al momento del pedido: no cambia si el cliente edita o borra la dirección. */
export const deliveryAddressSnapshotSchema = z.object({
  label: z.string(),
  location: geoPointSchema,
  reference: z.string(),
  street: z.string().nullable(),
  neighborhood: z.string().nullable(),
});
export type DeliveryAddressSnapshot = z.infer<typeof deliveryAddressSnapshotSchema>;

export const orderTimelineEventSchema = z.object({
  seq: z.int().positive(),
  type: orderEventTypeSchema,
  fromStatus: orderStatusSchema.nullable(),
  toStatus: orderStatusSchema,
  actorType: orderActorTypeSchema,
  reasonCode: orderReasonCodeSchema.nullable(),
  note: z.string().nullable(),
  occurredAt: z.iso.datetime(),
});
export type OrderTimelineEventDto = z.infer<typeof orderTimelineEventSchema>;

export const orderSchema = z.object({
  id: z.uuid(),
  storeId: z.uuid(),
  storeName: z.string(),
  status: orderStatusSchema,
  lines: z.array(pricedLineSchema).min(1),
  pricing: orderPricingSchema,
  paymentMethod: z.literal("cash"),
  cashChangeFor: moneySchema.nullable(),
  deliveryAddress: deliveryAddressSnapshotSchema,
  customerNote: z.string().nullable(),
  /** Plazo para que el comercio acepte; vencido, el pedido se cancela solo. */
  merchantResponseDueAt: z.iso.datetime().nullable(),
  estimatedReadyAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  timeline: z.array(orderTimelineEventSchema),
  allowedActions: z.array(orderActionSchema),
});
export type OrderDto = z.infer<typeof orderSchema>;
export const orderResponseSchema = z.object({ order: orderSchema });
export type OrderResponse = z.infer<typeof orderResponseSchema>;

export const orderSummarySchema = orderSchema.pick({ id: true, storeId: true, storeName: true, status: true, createdAt: true }).extend({
  total: moneySchema,
  itemCount: z.int().positive(),
});
export type OrderSummaryDto = z.infer<typeof orderSummarySchema>;

/** GET /v1/me/orders, /v1/merchant/orders y /v1/admin/orders (`?status=`): más recientes primero, paginado por cursor. */
export const orderListQuerySchema = z.object({
  status: orderStatusSchema.optional(),
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type OrderListQuery = z.infer<typeof orderListQuerySchema>;
export const orderListResponseSchema = z.object({
  orders: z.array(orderSummarySchema),
  nextCursor: z.string().nullable(),
});
export type OrderListResponse = z.infer<typeof orderListResponseSchema>;

/** Pedidos que el comercio tiene por atender: cada uno es una pestaña de su bandeja. */
export const MERCHANT_INBOX_STATUSES = ["PLACED", "ACCEPTED", "READY_FOR_PICKUP"] as const satisfies readonly OrderStatus[];
export type MerchantInboxStatus = (typeof MERCHANT_INBOX_STATUSES)[number];

/** GET /v1/merchant/orders/inbox: todas las pestañas en una sola respuesta, más recientes primero. */
export const merchantInboxResponseSchema = orderListResponseSchema.pick({ orders: true });
export type MerchantInboxResponse = z.infer<typeof merchantInboxResponseSchema>;

// ── Comandos (todos aceptan Idempotency-Key) ─────────────────────────────

/** POST /v1/orders/:id/cancel (cliente). */
export const cancelOrderRequestSchema = z.object({ reasonCode: customerCancelReasonSchema, note: note.optional() });
export type CancelOrderRequest = z.infer<typeof cancelOrderRequestSchema>;

/** POST /v1/merchant/orders/:id/accept. */
export const acceptOrderRequestSchema = z.object({ prepMinutes: z.int().min(5).max(120) });
export type AcceptOrderRequest = z.infer<typeof acceptOrderRequestSchema>;

/** POST /v1/merchant/orders/:id/reject. */
export const rejectOrderRequestSchema = z.object({ reasonCode: rejectReasonSchema, note: note.optional() });
export type RejectOrderRequest = z.infer<typeof rejectOrderRequestSchema>;

/** POST /v1/merchant/orders/:id/cancel (solo tras aceptar). */
export const merchantCancelOrderRequestSchema = z.object({ reasonCode: merchantCancelReasonSchema, note: note.optional() });
export type MerchantCancelOrderRequest = z.infer<typeof merchantCancelOrderRequestSchema>;

/** POST /v1/admin/orders/:id/cancel: la nota es obligatoria (queda como prueba). */
export const adminCancelOrderRequestSchema = z.object({ reasonCode: adminCancelReasonSchema, note });
export type AdminCancelOrderRequest = z.infer<typeof adminCancelOrderRequestSchema>;

/** Quién asume la comida que el repartidor ya pagó: el comercio le devolvió el dinero, o la plataforma. */
export const foodCostPayerSchema = z.enum(["platform", "merchant"]);
export type FoodCostPayer = z.infer<typeof foodCostPayerSchema>;

/** POST /v1/admin/orders/:id/resolve-failure: cierra una entrega fallida; la nota queda como prueba. */
export const resolveFailureRequestSchema = z.discriminatedUnion("resolution", [
  z.object({ resolution: z.literal("DELIVERED"), note }),
  z.object({ resolution: z.literal("CANCELLED"), foodCostPaidBy: foodCostPayerSchema, note }),
]);
export type ResolveFailureRequest = z.infer<typeof resolveFailureRequestSchema>;

/** POST /v1/courier/orders/:id/deliver. */
export const confirmDeliveryRequestSchema = z.object({ cashCollected: moneySchema.optional() });
export type ConfirmDeliveryRequest = z.infer<typeof confirmDeliveryRequestSchema>;

/** POST /v1/courier/orders/:id/failure. */
export const reportDeliveryFailureRequestSchema = z.object({ reasonCode: deliveryFailureReasonSchema, note: note.optional() });
export type ReportDeliveryFailureRequest = z.infer<typeof reportDeliveryFailureRequestSchema>;
