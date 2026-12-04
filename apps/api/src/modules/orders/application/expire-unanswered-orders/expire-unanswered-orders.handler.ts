import type { OrderRepository } from "../../domain/ports/order.repository.js";
import type { OrderCommandRunner } from "../run-order-command/order-command-runner.js";

const BATCH = 100;
const SYSTEM = { type: "system", id: null } as const;

/**
 * Cancela los pedidos que el comercio no respondió a tiempo, por la misma tabla de transiciones
 * (`system.merchant_timeout`). Si el comercio aceptó justo antes, la tabla lo rechaza y se ignora.
 */
export class ExpireUnansweredOrders {
  constructor(
    private readonly orders: OrderRepository,
    private readonly runner: OrderCommandRunner,
    private readonly now: () => Date,
  ) {}

  /** Devuelve cuántos canceló en esta pasada. */
  async runOnce(): Promise<number> {
    const overdue = await this.orders.findOverdueForResponse(this.now(), BATCH);
    let cancelled = 0;
    for (const id of overdue) {
      const result = await this.runner.run(id, SYSTEM, { type: "system.merchant_timeout" }, null, () => true);
      if (result.ok) cancelled++;
    }
    return cancelled;
  }
}
