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
