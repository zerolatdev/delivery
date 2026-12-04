import { z } from "zod";
import type { UnitOfWork } from "../../../../platform/db/index.js";
import { type DomainError, domainError, err, ok, type Result } from "../../../../shared-kernel/index.js";
import type { Actor, OrderCommand } from "../../domain/order-status.js";
import type { OrderTransitionError } from "../../domain/order-transitions.js";
import type { Order, OrderId } from "../../domain/order.js";
import type { OrderRepository } from "../../domain/ports/order.repository.js";

export type RunOrderCommandError = OrderTransitionError | DomainError<"NOT_FOUND"> | DomainError<"CONCURRENT_MODIFICATION">;

/** Cómo se protege cada endpoint: quién puede tocar ese pedido (dueño, comercio, repartidor asignado). */
export type CanAct = (order: Order) => boolean;

/**
 * Pasos comunes de toda acción sobre un pedido: leer, autorizar, reconocer el reintento por clave,
 * aplicar la tabla de transiciones y guardar. Si otro proceso escribió en medio, relee y reintenta una vez.
 */
export class OrderCommandRunner {
  constructor(
    private readonly uow: UnitOfWork,
    private readonly orders: OrderRepository,
    private readonly now: () => Date,
  ) {}

  async run(
    orderId: string,
    actor: Actor,
    command: OrderCommand,
    idempotencyKey: string | null,
    canAct: CanAct,
  ): Promise<Result<Order, RunOrderCommandError>> {
    if (!z.uuid().safeParse(orderId).success) return err(notFound());
    const id = orderId.toLowerCase() as OrderId;
    for (let attempt = 0; attempt < 2; attempt++) {
      const order = await this.orders.findById(id);
      // Un pedido ajeno responde igual que uno inexistente.
      if (!order || !canAct(order)) return err(notFound());
      if (idempotencyKey && (await this.orders.hasTransition(id, idempotencyKey))) return ok(order);
      const applied = order.apply(actor, command, this.now());
      if (!applied.ok) return applied;
      const saved = await this.uow.run(() => this.orders.save(order, idempotencyKey));
      if (saved.ok) return ok(order);
    }
    return err(domainError("conflict", "CONCURRENT_MODIFICATION", "El pedido cambió mientras se procesaba; intenta de nuevo"));
  }
}

const notFound = () => domainError("not_found", "NOT_FOUND", "Pedido no encontrado");
