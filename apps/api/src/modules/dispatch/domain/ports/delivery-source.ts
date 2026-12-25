import type { OpenDeliveryInput } from "../delivery.js";

/** Datos para abrir la entrega de un pedido (los pide a orders y catalog por sus fachadas). */
export interface DeliverySource {
  /** `null` si el pedido o el comercio no existen; `"not_awaiting_pickup"` si el pedido ya no espera retiro (p. ej. se canceló). */
  forOrder(orderId: string): Promise<Omit<OpenDeliveryInput, "id"> | "not_awaiting_pickup" | null>;
}

export const DELIVERY_SOURCE = Symbol("DELIVERY_SOURCE");
