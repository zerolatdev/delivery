import type { OpenDeliveryInput } from "../delivery.js";

/** Datos para abrir la entrega de un pedido (los pide a orders y catalog por sus fachadas). */
export interface DeliverySource {
  /** `null` si el pedido o el comercio no existen. */
  forOrder(orderId: string): Promise<Omit<OpenDeliveryInput, "id"> | null>;
}

export const DELIVERY_SOURCE = Symbol("DELIVERY_SOURCE");
