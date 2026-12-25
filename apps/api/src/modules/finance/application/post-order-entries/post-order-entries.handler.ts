import type { FoodCostPayer } from "@delivery/shared";
import { JournalEntry, type JournalKind, type JournalLine } from "../../domain/journal-entry.js";
import { deliveredLines, failedLines, pickedUpLines } from "../../domain/order-postings.js";
import type { OrderTerms } from "../../domain/order-terms.js";
import type { JournalRepository } from "../../domain/ports/journal.repository.js";
import type { OrderTermsRepository } from "../../domain/ports/order-terms.repository.js";

export type OrderMoneyFact = OrderFactBase &
  ({ readonly type: "picked_up" | "delivered" } | { readonly type: "failed"; readonly foodCostPaidBy: FoodCostPayer });

interface OrderFactBase {
  readonly orderId: string;
  /** `null` si no lo hizo un repartidor (administración cerró una entrega fallida). */
  readonly courierId: string | null;
  readonly occurredAt: Date;
}

interface Posting {
  readonly kind: JournalKind;
  readonly idempotencyKey: string;
  readonly lines: JournalLine[];
}

const pickupKey = (orderId: string) => `picked-up:${orderId}`;

function postingFor(fact: OrderMoneyFact, terms: OrderTerms, courierId: string): Posting {
  switch (fact.type) {
    case "picked_up":
      return { kind: "order_picked_up", idempotencyKey: pickupKey(fact.orderId), lines: pickedUpLines(terms, courierId) };
    case "delivered":
      return { kind: "order_delivered", idempotencyKey: `delivered:${fact.orderId}`, lines: deliveredLines(terms, courierId) };
    case "failed":
      return { kind: "delivery_failed", idempotencyKey: `failed:${fact.orderId}`, lines: failedLines(terms, courierId, fact.foodCostPaidBy) };
  }
}

/**
 * Asienta el dinero de cada hecho del pedido, una vez por hecho y sin depender del orden de llegada.
 * Si falta un dato lanza: el relay reintenta y lo deja visible; un hecho de dinero nunca se descarta.
 */
export class PostOrderEntries {
  constructor(
    private readonly journal: JournalRepository,
    private readonly terms: OrderTermsRepository,
    private readonly newId: () => string,
  ) {}

  async execute(fact: OrderMoneyFact): Promise<void> {
    const { orderId, occurredAt } = fact;
    const terms = await this.terms.find(orderId);
    if (!terms) throw new Error(`El pedido ${orderId} no tiene condiciones fijadas`);
    if (terms.subtotal.isZero()) return; // sin comida que pagar no se mueve dinero

    const courierId = fact.courierId ?? (await this.journal.courierOfEntry(pickupKey(orderId)));
    if (!courierId) throw new Error(`No se sabe qué repartidor recogió el pedido ${orderId}`);

    const posting = postingFor(fact, terms, courierId);
    if (posting.lines.length === 0) return;
    const entry = JournalEntry.create({
      id: this.newId(),
      ...posting,
      orderId,
      note: null,
      createdBy: null,
      occurredAt,
    });
    if (!entry.ok) throw new Error(`Asiento inválido del pedido ${orderId}: ${entry.error.message}`);
    await this.journal.append(entry.value);
  }
}
