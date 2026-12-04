import type { GeoPoint, Money } from "../../shared-kernel/index.js";

/** Lo que dispatch necesita para abrir la entrega de un pedido aceptado. */
export interface OrderDeliveryDetails {
  readonly orderId: string;
  readonly customerId: string;
  readonly storeId: string;
  readonly storeName: string;
  /** Pago en efectivo: el repartidor cobra el total del pedido. */
  readonly cashToCollect: Money;
  readonly dropoff: {
    readonly location: GeoPoint;
    readonly reference: string;
    readonly street: string | null;
    readonly neighborhood: string | null;
  };
}

/** Fachada de orders para otros módulos. */
export interface OrdersApi {
  /** `null` si el pedido no existe. */
  deliveryDetails(orderId: string): Promise<OrderDeliveryDetails | null>;
}

export const ORDERS_API = Symbol("ORDERS_API");
