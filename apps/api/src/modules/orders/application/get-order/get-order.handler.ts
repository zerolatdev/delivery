import { z } from "zod";
import { type DomainError, domainError, err, ok, type Result } from "../../../../shared-kernel/index.js";
import type { OrderTimelineEntry } from "../../domain/order-events.js";
import type { Order, OrderId } from "../../domain/order.js";
import type { OrderRepository } from "../../domain/ports/order.repository.js";

export interface OrderDetail {
  readonly order: Order;
  readonly timeline: readonly OrderTimelineEntry[];
}

/** El cliente solo ve sus pedidos; uno ajeno responde igual que uno inexistente. */
export class GetCustomerOrder {
  constructor(private readonly orders: OrderRepository) {}

  async execute(customerId: string, orderId: string): Promise<Result<OrderDetail, DomainError<"NOT_FOUND">>> {
    const notFound = err(domainError("not_found", "NOT_FOUND", "Pedido no encontrado"));
    if (!z.uuid().safeParse(orderId).success) return notFound;
    const id = orderId.toLowerCase() as OrderId;
    const order = await this.orders.findById(id);
    if (!order || order.state.customerId !== customerId) return notFound;
    return ok({ order, timeline: await this.orders.timeline(id) });
  }
}
