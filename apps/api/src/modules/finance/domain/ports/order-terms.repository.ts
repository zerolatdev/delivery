import type { OrderTerms } from "../order-terms.js";

export interface OrderTermsRepository {
  find(orderId: string): Promise<OrderTerms | null>;
  /** Si el pedido ya tiene condiciones, no las cambia. */
  insertIfAbsent(terms: OrderTerms): Promise<void>;
}

export const ORDER_TERMS_REPOSITORY = Symbol("ORDER_TERMS_REPOSITORY");
