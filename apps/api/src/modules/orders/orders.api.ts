import type { DomainError, GeoPoint, Money, Result } from "../../shared-kernel/index.js";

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

/** Cambios de la entrega que dispatch informa al pedido (anotaciones en su línea de tiempo). */
export type DispatchUpdate = { readonly type: "courier_assigned"; readonly courierId: string } | { readonly type: "courier_unassigned" };

/** Fachada de orders para otros módulos. */
export interface OrdersApi {
  /** `null` si el pedido no existe. */
  deliveryDetails(orderId: string): Promise<OrderDeliveryDetails | null>;
  /** Falla si el pedido ya no admite el cambio (p. ej. se canceló mientras tanto). */
  recordDispatchUpdate(orderId: string, update: DispatchUpdate): Promise<Result<void, DomainError>>;
}

export const ORDERS_API = Symbol("ORDERS_API");
