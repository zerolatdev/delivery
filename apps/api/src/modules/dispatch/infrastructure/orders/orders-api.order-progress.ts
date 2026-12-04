import type { ReportDeliveryFailureRequest } from "@delivery/shared";
import type { DomainError, Result } from "../../../../shared-kernel/index.js";
import type { OrdersApi } from "../../../orders/index.js";
import type { OrderProgress } from "../../domain/ports/order-progress.js";

export class OrdersApiOrderProgress implements OrderProgress {
  constructor(private readonly orders: OrdersApi) {}

  courierAssigned(orderId: string, courierId: string): Promise<Result<void, DomainError>> {
    return this.orders.recordDispatchUpdate(orderId, { type: "courier_assigned", courierId });
  }

  courierUnassigned(orderId: string): Promise<Result<void, DomainError>> {
    return this.orders.recordDispatchUpdate(orderId, { type: "courier_unassigned" });
  }

  pickedUp(orderId: string, courierId: string): Promise<Result<void, DomainError>> {
    return this.orders.applyCourierAction(orderId, courierId, { type: "confirm_pickup" });
  }

  delivered(orderId: string, courierId: string, cashCollectedCents: number | null): Promise<Result<void, DomainError>> {
    return this.orders.applyCourierAction(orderId, courierId, { type: "confirm_delivery", cashCollectedCents });
  }

  deliveryFailed(orderId: string, courierId: string, reason: ReportDeliveryFailureRequest): Promise<Result<void, DomainError>> {
    return this.orders.applyCourierAction(orderId, courierId, { type: "report_failure", ...reason });
  }
}
