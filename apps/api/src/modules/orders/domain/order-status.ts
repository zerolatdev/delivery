import type {
  AdminCancelOrderRequest,
  CancelOrderRequest,
  MerchantCancelOrderRequest,
  OrderActorType,
  OrderStatus,
  RejectOrderRequest,
  ReportDeliveryFailureRequest,
  ResolveFailureRequest,
} from "@delivery/shared";

export type { OrderActorType, OrderStatus };

export const TERMINAL_STATUSES: ReadonlySet<OrderStatus> = new Set(["DELIVERED", "REJECTED", "CANCELLED"]);
export const isTerminal = (status: OrderStatus): boolean => TERMINAL_STATUSES.has(status);
export const isAwaitingPickup = (status: OrderStatus): boolean => status === "ACCEPTED" || status === "READY_FOR_PICKUP";

/** Quién pide el cambio. La propiedad (dueño del pedido, del comercio, repartidor asignado) la verifica el caso de uso. */
export interface Actor {
  readonly type: OrderActorType;
  /** Cuenta que actúa; `null` para el sistema. */
  readonly id: string | null;
}

/** Comandos sobre un pedido ya creado (`place` lo crea la fábrica del agregado). */
export type OrderCommand =
  | { readonly type: "merchant.accept"; readonly prepMinutes: number }
  | ({ readonly type: "merchant.reject" } & RejectOrderRequest)
  | ({ readonly type: "customer.cancel" } & CancelOrderRequest)
  | { readonly type: "system.merchant_timeout" }
  | { readonly type: "merchant.mark_ready" }
  | ({ readonly type: "merchant.cancel" } & MerchantCancelOrderRequest)
  | { readonly type: "merchant.update_eta"; readonly prepMinutes: number }
  | ({ readonly type: "admin.cancel" } & AdminCancelOrderRequest)
  | { readonly type: "courier.confirm_pickup" }
  | { readonly type: "courier.confirm_delivery"; readonly cashCollectedCents: number | null }
  | ({ readonly type: "courier.report_failure" } & ReportDeliveryFailureRequest)
  | ({ readonly type: "admin.resolve_failure" } & ResolveFailureRequest)
  | { readonly type: "dispatch.courier_assigned"; readonly courierId: string }
  | { readonly type: "dispatch.courier_unassigned" };

export type OrderCommandType = OrderCommand["type"];
