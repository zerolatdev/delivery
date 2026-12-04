import type { DomainError, Result } from "../../../../shared-kernel/index.js";
import type { OrdersApi } from "../../../orders/index.js";
import type { OrderProgress } from "../../domain/ports/order-progress.js";

export class OrdersApiOrderProgress implements OrderProgress {
  constructor(private readonly orders: OrdersApi) {}

  courierAssigned(orderId: string, courierId: string): Promise<Result<void, DomainError>> {
    return this.orders.recordDispatchUpdate(orderId, { type: "courier_assigned", courierId });
  }
}
