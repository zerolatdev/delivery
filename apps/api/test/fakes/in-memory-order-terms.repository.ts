import type { OrderTerms } from "../../src/modules/finance/domain/order-terms.js";
import type { OrderTermsRepository } from "../../src/modules/finance/domain/ports/order-terms.repository.js";

export class InMemoryOrderTermsRepository implements OrderTermsRepository {
  private readonly byOrder = new Map<string, OrderTerms>();

  async find(orderId: string): Promise<OrderTerms | null> {
    return this.byOrder.get(orderId) ?? null;
  }

  async insertIfAbsent(terms: OrderTerms): Promise<void> {
    if (!this.byOrder.has(terms.orderId)) this.byOrder.set(terms.orderId, terms);
  }
}
