import { JournalEntry, type JournalKind, type JournalLine } from "../../domain/journal-entry.js";
import { deliveredLines, pickedUpLines } from "../../domain/order-postings.js";
import type { OrderTerms } from "../../domain/order-terms.js";
import type { JournalRepository } from "../../domain/ports/journal.repository.js";
import type { OrderTermsRepository } from "../../domain/ports/order-terms.repository.js";

export interface OrderMoneyFact {
  readonly type: "picked_up" | "delivered";
  readonly orderId: string;
  /** `null` si no lo hizo un repartidor (administración cerró una entrega fallida). */
  readonly courierId: string | null;
  readonly occurredAt: Date;
}

interface Posting {
  readonly kind: JournalKind;
  readonly key: (orderId: string) => string;
  readonly lines: (terms: OrderTerms, courierId: string) => JournalLine[];
}

const pickupKey = (orderId: string) => `picked-up:${orderId}`;
const POSTINGS: Readonly<Record<OrderMoneyFact["type"], Posting>> = {
  picked_up: { kind: "order_picked_up", key: pickupKey, lines: pickedUpLines },
  delivered: { kind: "order_delivered", key: (id) => `delivered:${id}`, lines: deliveredLines },
};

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

    const posting = POSTINGS[fact.type];
    const lines = posting.lines(terms, courierId);
    if (lines.length === 0) return;
    const entry = JournalEntry.create({
      id: this.newId(),
      kind: posting.kind,
      idempotencyKey: posting.key(orderId),
      orderId,
      note: null,
      createdBy: null,
      occurredAt,
      lines,
    });
    if (!entry.ok) throw new Error(`Asiento inválido del pedido ${orderId}: ${entry.error.message}`);
    await this.journal.append(entry.value);
  }
}
