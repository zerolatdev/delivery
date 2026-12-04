import type { AdminCancelOrderRequest, CancelOrderRequest } from "@delivery/shared";
import type { Result } from "../../../../shared-kernel/index.js";
import type { Order } from "../../domain/order.js";
import type { OrderCommandRunner, RunOrderCommandError } from "../run-order-command/order-command-runner.js";

/** Cancelación por el cliente (solo en PLACED, decisión D7) o por un admin (ACCEPTED o READY_FOR_PICKUP). */
export class CancelOrder {
  constructor(private readonly runner: OrderCommandRunner) {}

  byCustomer(customerId: string, orderId: string, body: CancelOrderRequest, key: string | null): Promise<Result<Order, RunOrderCommandError>> {
    const actor = { type: "customer", id: customerId } as const;
    return this.runner.run(orderId, actor, { type: "customer.cancel", ...body }, key, (o) => o.state.customerId === customerId);
  }

  byAdmin(adminId: string, orderId: string, body: AdminCancelOrderRequest, key: string | null): Promise<Result<Order, RunOrderCommandError>> {
    const actor = { type: "admin", id: adminId } as const;
    return this.runner.run(orderId, actor, { type: "admin.cancel", ...body }, key, () => true);
  }
}
