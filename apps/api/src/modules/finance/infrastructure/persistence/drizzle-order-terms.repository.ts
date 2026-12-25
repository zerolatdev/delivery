import { eq } from "drizzle-orm";
import type { DbExecutor } from "../../../../platform/db/index.js";
import { Money } from "../../../../shared-kernel/index.js";
import type { OrderTerms } from "../../domain/order-terms.js";
import type { OrderTermsRepository } from "../../domain/ports/order-terms.repository.js";
import { orderTerms } from "./finance.schema.js";

// Lo guardado ya pasó por el dominio: un monto inválido es una fila corrupta (bug), no un error de negocio.
function money(cents: number): Money {
  const result = Money.fromCents(cents);
  if (!result.ok) throw new Error(`Monto inválido en finance: ${cents}`);
  return result.value;
}

export class DrizzleOrderTermsRepository implements OrderTermsRepository {
  constructor(private readonly executor: DbExecutor) {}

  async find(orderId: string): Promise<OrderTerms | null> {
    const [row] = await this.executor.get().select().from(orderTerms).where(eq(orderTerms.orderId, orderId));
    if (!row) return null;
    return {
      orderId: row.orderId,
      storeId: row.storeId,
      subtotal: money(row.subtotalCents),
      deliveryFee: money(row.deliveryFeeCents),
      commissionBps: row.commissionBps,
      commission: money(row.commissionCents),
      merchantPayout: money(row.merchantPayoutCents),
    };
  }

  async insertIfAbsent(terms: OrderTerms): Promise<void> {
    await this.executor
      .get()
      .insert(orderTerms)
      .values({
        orderId: terms.orderId,
        storeId: terms.storeId,
        subtotalCents: terms.subtotal.cents,
        deliveryFeeCents: terms.deliveryFee.cents,
        commissionBps: terms.commissionBps,
        commissionCents: terms.commission.cents,
        merchantPayoutCents: terms.merchantPayout.cents,
      })
      .onConflictDoNothing({ target: orderTerms.orderId });
  }
}
