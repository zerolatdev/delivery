import { z } from "zod";
import { moneySchema } from "./money";

// Finanzas del pago en efectivo: el repartidor paga al local al recoger y debe la comisión a la plataforma.

/** `owes`: el repartidor debe a la plataforma; `in_favor`: la plataforma le debe a él. */
export const cashBalanceSideSchema = z.enum(["owes", "in_favor", "settled"]);
export type CashBalanceSide = z.infer<typeof cashBalanceSideSchema>;

export const cashEntryKindSchema = z.enum(["order_picked_up", "order_delivered", "delivery_failed", "courier_payment", "adjustment"]);
export type CashEntryKind = z.infer<typeof cashEntryKindSchema>;

export const courierCashEntrySchema = z.object({
  id: z.uuid(),
  kind: cashEntryKindSchema,
  orderId: z.uuid().nullable(),
  /** Efecto en lo que debe el repartidor. */
  effect: z.enum(["increases_debt", "decreases_debt"]),
  amount: moneySchema,
  occurredAt: z.iso.datetime({ offset: true }),
});
export type CourierCashEntry = z.infer<typeof courierCashEntrySchema>;

/** GET /v1/courier/me/cash */
export const courierCashResponseSchema = z.object({
  side: cashBalanceSideSchema,
  balance: moneySchema,
  /** Deuda desde la que no puede aceptar entregas nuevas. */
  limit: moneySchema,
  canAccept: z.boolean(),
  /** Últimos movimientos, el más reciente primero. */
  entries: z.array(courierCashEntrySchema),
});
export type CourierCashResponse = z.infer<typeof courierCashResponseSchema>;

// ── Comercio ─────────────────────────────────────────────────────────────

/**
 * GET /v1/merchant/orders/:id/payout: lo que el repartidor le paga al recoger. `null` si aún no se
 * calcula (unos segundos después de aceptar) o si el pedido no es suyo.
 */
export const orderPayoutResponseSchema = z.object({
  payout: z.object({ subtotal: moneySchema, commission: moneySchema, amount: moneySchema }).nullable(),
});
export type OrderPayoutResponse = z.infer<typeof orderPayoutResponseSchema>;

// ── Administración ───────────────────────────────────────────────────────

export const courierBalanceResponseSchema = z.object({ side: cashBalanceSideSchema, balance: moneySchema });
export type CourierBalanceResponse = z.infer<typeof courierBalanceResponseSchema>;

/** GET /v1/admin/finance/courier-balances: solo quienes tienen saldo; primero los que más deben. */
export const courierBalancesResponseSchema = z.object({
  couriers: z.array(courierBalanceResponseSchema.extend({ courierId: z.uuid() })),
});
export type CourierBalancesResponse = z.infer<typeof courierBalancesResponseSchema>;

const positiveMoneySchema = moneySchema.refine((m) => m.cents > 0, { message: "El monto debe ser mayor que cero" });

/**
 * POST /v1/admin/finance/couriers/:id/payments (Idempotency-Key obligatoria). `received`: el repartidor
 * entregó efectivo; `paid_out`: la plataforma le pagó. Ninguno puede superar el saldo pendiente.
 */
export const recordCourierPaymentRequestSchema = z.object({
  direction: z.enum(["received", "paid_out"]),
  amount: positiveMoneySchema,
  note: z.string().trim().min(1).max(280).optional(),
});
export type RecordCourierPaymentRequest = z.infer<typeof recordCourierPaymentRequestSchema>;

export const adjustmentCauseSchema = z.enum(["payment_error", "unrecorded_pickup", "other"]);
export type AdjustmentCause = z.infer<typeof adjustmentCauseSchema>;

/** POST /v1/admin/finance/couriers/:id/adjustments (Idempotency-Key obligatoria). La nota queda como prueba. */
export const recordAdjustmentRequestSchema = z.object({
  /** `credit`: a favor del repartidor; `debit`: aumenta lo que debe. */
  direction: z.enum(["credit", "debit"]),
  amount: positiveMoneySchema,
  cause: adjustmentCauseSchema,
  note: z.string().trim().min(1).max(280),
});
export type RecordAdjustmentRequest = z.infer<typeof recordAdjustmentRequestSchema>;
