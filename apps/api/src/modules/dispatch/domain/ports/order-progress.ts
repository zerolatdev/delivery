import type { ReportDeliveryFailureRequest } from "@delivery/shared";
import type { DomainError, Result } from "../../../../shared-kernel/index.js";

/** Lo que dispatch informa al pedido (D3: orders se entera por su fachada, en la misma transacción). */
export interface OrderProgress {
  /** Falla si el pedido ya no lo admite (p. ej. se canceló mientras el repartidor aceptaba). */
  courierAssigned(orderId: string, courierId: string): Promise<Result<void, DomainError>>;
  courierUnassigned(orderId: string): Promise<Result<void, DomainError>>;
  /** Falla si el comercio aún no marcó el pedido como listo (ORDER_TRANSITION_NOT_ALLOWED). */
  pickedUp(orderId: string, courierId: string): Promise<Result<void, DomainError>>;
  /** Falla si el efectivo cobrado no coincide con el total (CASH_AMOUNT_MISMATCH). */
  delivered(orderId: string, courierId: string, cashCollectedCents: number | null): Promise<Result<void, DomainError>>;
  deliveryFailed(orderId: string, courierId: string, reason: ReportDeliveryFailureRequest): Promise<Result<void, DomainError>>;
}

export const ORDER_PROGRESS = Symbol("ORDER_PROGRESS");
