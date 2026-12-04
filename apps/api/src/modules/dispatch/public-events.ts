import { z } from "zod";

// Hechos que dispatch publica en el outbox. Solo ids: nada de direcciones ni nombres.
/** La entrega quedó disponible para los repartidores (al abrirse o al liberarla un repartidor). */
export const DELIVERY_OPENED = "dispatch.delivery_opened";
export const COURIER_ASSIGNED = "dispatch.courier_assigned";
/** Se canceló una entrega que ya tenía repartidor. */
export const DELIVERY_CANCELLED = "dispatch.delivery_cancelled";

export const deliveryEventPayloadSchema = z.object({
  deliveryId: z.uuid(),
  orderId: z.uuid(),
  customerId: z.uuid(),
  courierId: z.uuid().nullable(),
});
export type DeliveryEventPayload = z.infer<typeof deliveryEventPayloadSchema>;
