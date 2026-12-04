import { COURIER_ASSIGNED, DELIVERY_CANCELLED, DELIVERY_OPENED, deliveryEventPayloadSchema } from "../dispatch/index.js";
import {
  ORDER_ACCEPTED,
  ORDER_CANCELLED,
  ORDER_DELIVERED,
  ORDER_DELIVERY_FAILED,
  ORDER_PICKED_UP,
  ORDER_REJECTED,
  orderStatusChangedPayloadSchema,
} from "../orders/index.js";

/** A quién va el aviso: una cuenta, o todos los repartidores en turno sin entrega (se resuelve al enviar). */
export type Audience = { readonly type: "account"; readonly accountId: string } | { readonly type: "available_couriers" };

/** Textos sin datos personales (ni dirección, ni nombres, ni montos). */
export interface Notification {
  readonly templateKey: string;
  readonly audience: Audience;
  readonly title: string;
  readonly body: string;
  readonly data: Readonly<Record<string, string>>;
}

type Template = { readonly title: string; readonly body: string };
type Route = (payload: unknown) => { audience: Audience; data: Record<string, string> } | null;

const toCustomerOfOrder: Route = (payload) => {
  const order = orderStatusChangedPayloadSchema.parse(payload);
  return { audience: { type: "account", accountId: order.customerId }, data: { orderId: order.orderId } };
};

/**
 * Tabla evento → aviso (avisos de servicio: base contractual, sin consentimiento de marketing).
 * Agregar un aviso = agregar una fila, sin tocar el despachador.
 */
const ROUTES: Readonly<Record<string, Template & { readonly route: Route }>> = {
  [ORDER_ACCEPTED]: { title: "Pedido aceptado", body: "El local ya está preparando tu pedido.", route: toCustomerOfOrder },
  [ORDER_PICKED_UP]: { title: "Tu pedido va en camino", body: "El repartidor ya lo recogió.", route: toCustomerOfOrder },
  [ORDER_DELIVERED]: { title: "Pedido entregado", body: "¡Buen provecho!", route: toCustomerOfOrder },
  [ORDER_DELIVERY_FAILED]: { title: "No pudimos entregar tu pedido", body: "Abre la app para ver el detalle.", route: toCustomerOfOrder },
  [ORDER_REJECTED]: { title: "El local no pudo tomar tu pedido", body: "Abre la app para ver el detalle.", route: toCustomerOfOrder },
  [ORDER_CANCELLED]: {
    title: "Pedido cancelado",
    body: "Abre la app para ver el detalle.",
    // Quien cancela no necesita que le avisen de su propia acción.
    route: (payload) => (orderStatusChangedPayloadSchema.parse(payload).actorType === "customer" ? null : toCustomerOfOrder(payload)),
  },
  [DELIVERY_OPENED]: {
    title: "Nueva entrega disponible",
    body: "Abre la app para tomarla.",
    route: (payload) => ({ audience: { type: "available_couriers" }, data: { deliveryId: deliveryEventPayloadSchema.parse(payload).deliveryId } }),
  },
  [COURIER_ASSIGNED]: {
    title: "Un repartidor tomó tu pedido",
    body: "Te avisaremos cuando lo recoja.",
    route: (payload) => {
      const d = deliveryEventPayloadSchema.parse(payload);
      return { audience: { type: "account", accountId: d.customerId }, data: { orderId: d.orderId } };
    },
  },
  [DELIVERY_CANCELLED]: {
    title: "Entrega cancelada",
    body: "El pedido se canceló. No hace falta recogerlo.",
    route: (payload) => {
      const d = deliveryEventPayloadSchema.parse(payload);
      return d.courierId ? { audience: { type: "account", accountId: d.courierId }, data: { deliveryId: d.deliveryId } } : null;
    },
  },
};

export const ROUTED_EVENT_TYPES = Object.keys(ROUTES);

export function notificationFor(eventType: string, payload: unknown): Notification | null {
  const entry = ROUTES[eventType];
  const routed = entry?.route(payload);
  if (!entry || !routed) return null;
  return { templateKey: eventType, audience: routed.audience, title: entry.title, body: entry.body, data: { type: eventType, ...routed.data } };
}
