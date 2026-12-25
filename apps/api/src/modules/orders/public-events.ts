import { foodCostPayerSchema, ORDER_ACTOR_TYPES, orderStatusSchema } from "@delivery/shared";
import { z } from "zod";

// Eventos que orders publica en el outbox (uno por cambio de estado). Los consumidores importan desde index.ts.
export const ORDER_ACCEPTED = "orders.accepted";
export const ORDER_PICKED_UP = "orders.picked_up";
export const ORDER_DELIVERED = "orders.delivered";
export const ORDER_DELIVERY_FAILED = "orders.delivery_failed";
export const ORDER_REJECTED = "orders.rejected";
export const ORDER_CANCELLED = "orders.cancelled";

/** Lo que un consumidor puede leer del payload (domain/order-events.ts escribe más campos). */
export const orderStatusChangedPayloadSchema = z.object({
  orderId: z.uuid(),
  storeId: z.uuid(),
  customerId: z.uuid(),
  actorType: z.enum(ORDER_ACTOR_TYPES),
  fromStatus: orderStatusSchema.nullable(),
  /** Quien recogió, entregó o reportó el fallo; `null` si no actuó un repartidor (o en eventos antiguos). */
  courierId: z.uuid().nullable().default(null),
  /** Solo al cancelar una entrega fallida (fromStatus DELIVERY_FAILED). */
  foodCostPaidBy: foodCostPayerSchema.nullable().default(null),
});
export type OrderStatusChangedPayload = z.infer<typeof orderStatusChangedPayloadSchema>;
