import type { DomainError, Result } from "../../../../shared-kernel/index.js";

/** Lo que dispatch informa al pedido (D3: orders se entera por su fachada, en la misma transacción). */
export interface OrderProgress {
  /** Falla si el pedido ya no lo admite (p. ej. se canceló mientras el repartidor aceptaba). */
  courierAssigned(orderId: string, courierId: string): Promise<Result<void, DomainError>>;
}

export const ORDER_PROGRESS = Symbol("ORDER_PROGRESS");
