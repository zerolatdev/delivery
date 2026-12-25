import type { ReportDeliveryFailureRequest } from "@delivery/shared";
import type { DomainError, GeoPoint, Money, Result } from "../../shared-kernel/index.js";

/** Lo que dispatch necesita para abrir la entrega de un pedido aceptado. */
export interface OrderDeliveryDetails {
  readonly orderId: string;
  readonly customerId: string;
  readonly storeId: string;
  readonly storeName: string;
  /** El pedido sigue esperando que lo retiren (aceptado o listo): si no, ya no hay nada que repartir. */
  readonly awaitingPickup: boolean;
  /** Pago en efectivo: el repartidor cobra el total del pedido. */
  readonly cashToCollect: Money;
  /** Comida, sin envío. */
  readonly subtotal: Money;
  readonly deliveryFee: Money;
  readonly dropoff: {
    readonly location: GeoPoint;
    readonly reference: string;
    readonly street: string | null;
    readonly neighborhood: string | null;
  };
}

/** Cambios de la entrega que dispatch informa al pedido (anotaciones en su línea de tiempo). */
export type DispatchUpdate = { readonly type: "courier_assigned"; readonly courierId: string } | { readonly type: "courier_unassigned" };

/** Acciones físicas del repartidor sobre el pedido; dispatch ya verificó que es el asignado (D3). */
export type CourierAction =
  | { readonly type: "confirm_pickup" }
  | { readonly type: "confirm_delivery"; readonly cashCollectedCents: number | null }
  | ({ readonly type: "report_failure" } & ReportDeliveryFailureRequest);

/** Fachada de orders para otros módulos. */
export interface OrdersApi {
  /** `null` si el pedido no existe. */
  deliveryDetails(orderId: string): Promise<OrderDeliveryDetails | null>;
  /** Falla si el pedido ya no admite el cambio (p. ej. se canceló mientras tanto). */
  recordDispatchUpdate(orderId: string, update: DispatchUpdate): Promise<Result<void, DomainError>>;
  /** Pasa por la tabla de transiciones del pedido (p. ej. efectivo distinto del total → CASH_AMOUNT_MISMATCH). */
  applyCourierAction(orderId: string, courierId: string, action: CourierAction): Promise<Result<void, DomainError>>;
}

export const ORDERS_API = Symbol("ORDERS_API");
