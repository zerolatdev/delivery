import { type DomainError, domainError, err, type Result } from "../../../../shared-kernel/index.js";
import type { OrderCommand } from "../../domain/order-status.js";
import type { Order } from "../../domain/order.js";
import type { MerchantStoreLookup } from "../../domain/ports/merchant-store-lookup.js";
import type { OrderCommandRunner, RunOrderCommandError } from "../run-order-command/order-command-runner.js";

export type MerchantCommand = Extract<
  OrderCommand,
  { type: "merchant.accept" | "merchant.reject" | "merchant.mark_ready" | "merchant.cancel" }
>;

/** Aceptar, rechazar, marcar listo o cancelar: solo sobre pedidos del comercio de la cuenta. */
export class MerchantOrderAction {
  constructor(
    private readonly stores: MerchantStoreLookup,
    private readonly runner: OrderCommandRunner,
  ) {}

  async execute(
    accountId: string,
    orderId: string,
    command: MerchantCommand,
    idempotencyKey: string | null,
  ): Promise<Result<Order, RunOrderCommandError | DomainError<"STORE_NOT_FOUND">>> {
    const storeId = await this.stores.storeIdOf(accountId);
    if (!storeId) return err(domainError("not_found", "STORE_NOT_FOUND", "La cuenta no tiene comercio"));
    const actor = { type: "merchant", id: accountId } as const;
    return this.runner.run(orderId, actor, command, idempotencyKey, (order) => order.state.storeId === storeId);
  }
}
