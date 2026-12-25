import type { ResolveFailureRequest } from "@delivery/shared";
import type { Result } from "../../../../shared-kernel/index.js";
import type { Order } from "../../domain/order.js";
import type { OrderCommandRunner, RunOrderCommandError } from "../run-order-command/order-command-runner.js";

/** Un admin cierra una entrega fallida: se entregó al final, o se cancela y se dice quién asume la comida. */
export class ResolveFailure {
  constructor(private readonly runner: OrderCommandRunner) {}

  execute(adminId: string, orderId: string, body: ResolveFailureRequest, key: string | null): Promise<Result<Order, RunOrderCommandError>> {
    const actor = { type: "admin", id: adminId } as const;
    return this.runner.run(orderId, actor, { type: "admin.resolve_failure", ...body }, key, () => true);
  }
}
