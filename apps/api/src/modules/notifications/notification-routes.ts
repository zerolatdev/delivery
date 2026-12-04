import {
  ORDER_ACCEPTED,
  ORDER_CANCELLED,
  ORDER_DELIVERED,
  ORDER_DELIVERY_FAILED,
  ORDER_PICKED_UP,
  ORDER_REJECTED,
  type OrderStatusChangedPayload,
  orderStatusChangedPayloadSchema,
} from "../orders/index.js";

/** Aviso a una cuenta. Textos sin datos personales (ni dirección, ni nombres, ni montos). */
export interface Notification {
  readonly templateKey: string;
  readonly accountId: string;
  readonly title: string;
  readonly body: string;
  readonly data: Readonly<Record<string, string>>;
}

type Template = { readonly title: string; readonly body: string };

/** Avisos de servicio al cliente (base: el contrato; no requieren consentimiento de marketing). */
const ORDER_TEMPLATES: Readonly<Record<string, Template>> = {
  [ORDER_ACCEPTED]: { title: "Pedido aceptado", body: "El local ya está preparando tu pedido." },
  [ORDER_PICKED_UP]: { title: "Tu pedido va en camino", body: "El repartidor ya lo recogió." },
  [ORDER_DELIVERED]: { title: "Pedido entregado", body: "¡Buen provecho!" },
  [ORDER_DELIVERY_FAILED]: { title: "No pudimos entregar tu pedido", body: "Abre la app para ver el detalle." },
  [ORDER_REJECTED]: { title: "El local no pudo tomar tu pedido", body: "Abre la app para ver el detalle." },
  [ORDER_CANCELLED]: { title: "Pedido cancelado", body: "Abre la app para ver el detalle." },
};

/** Tabla evento → aviso. Agregar un aviso = agregar una fila, sin tocar el despachador. */
export const ROUTED_EVENT_TYPES = Object.keys(ORDER_TEMPLATES);

export function notificationFor(eventType: string, payload: unknown): Notification | null {
  const template = ORDER_TEMPLATES[eventType];
  if (!template) return null;
  const order: OrderStatusChangedPayload = orderStatusChangedPayloadSchema.parse(payload);
  // Quien cancela no necesita que le avisen de su propia acción.
  if (eventType === ORDER_CANCELLED && order.actorType === "customer") return null;
  return {
    templateKey: eventType,
    accountId: order.customerId,
    ...template,
    data: { type: eventType, orderId: order.orderId },
  };
}
