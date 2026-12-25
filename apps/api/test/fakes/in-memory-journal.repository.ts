import type { JournalEntry } from "../../src/modules/finance/domain/journal-entry.js";
import type { CourierBalance, CourierMovement, JournalRepository } from "../../src/modules/finance/domain/ports/journal.repository.js";
import { Money } from "../../src/shared-kernel/index.js";

export class InMemoryJournalRepository implements JournalRepository {
  readonly entries: JournalEntry[] = [];

  async append(entry: JournalEntry): Promise<"inserted" | "duplicate"> {
    if (this.entries.some((e) => e.state.idempotencyKey === entry.state.idempotencyKey)) return "duplicate";
    this.entries.push(entry);
    return "inserted";
  }

  async courierOfEntry(idempotencyKey: string): Promise<string | null> {
    const entry = this.entries.find((e) => e.state.idempotencyKey === idempotencyKey);
    return entry?.state.lines.find((l) => l.account.kind === "courier_balance")?.account.ownerId ?? null;
  }

  async courierMovements(courierId: string, limit: number): Promise<CourierMovement[]> {
    return this.entries
      .flatMap(({ state: { id: entryId, kind, orderId, occurredAt, lines } }) =>
        lines
          .filter((l) => l.account.ownerId === courierId)
          .map(({ direction, amount }) => ({ entryId, kind, orderId, direction, amount, occurredAt })),
      )
      .sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime() || (a.entryId < b.entryId ? 1 : -1))
      .slice(0, limit);
  }

  async courierBalance(courierId: string): Promise<CourierBalance> {
    const lines = this.entries.flatMap((e) => e.state.lines).filter((l) => l.account.ownerId === courierId);
    const sum = (direction: "debit" | "credit") => Money.sum(lines.filter((l) => l.direction === direction).map((l) => l.amount));
    const [debit, credit] = [sum("debit"), sum("credit")];
    if (debit.equals(credit)) return { side: "settled", amount: Money.ZERO };
    return debit.isLessThan(credit)
      ? { side: "in_favor", amount: credit.subtract(debit) }
      : { side: "owes", amount: debit.subtract(credit) };
  }
}
