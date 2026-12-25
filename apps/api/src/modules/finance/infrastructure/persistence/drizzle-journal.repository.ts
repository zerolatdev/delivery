import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { v7 as uuidv7 } from "uuid";
import type { DbExecutor } from "../../../../platform/db/index.js";
import { Money } from "../../../../shared-kernel/index.js";
import type { AccountRef } from "../../domain/account.js";
import type { JournalEntry } from "../../domain/journal-entry.js";
import type { CourierBalance, CourierMovement, JournalRepository } from "../../domain/ports/journal.repository.js";
import { accounts, journalEntries, journalLines } from "./finance.schema.js";

export class DrizzleJournalRepository implements JournalRepository {
  constructor(private readonly executor: DbExecutor) {}

  async append(entry: JournalEntry): Promise<"inserted" | "duplicate"> {
    const tx = this.executor.requireTx();
    const { lines, ...header } = entry.state;
    // ON CONFLICT en vez de capturar 23505: la transacción del relay sigue usable.
    const inserted = await tx
      .insert(journalEntries)
      .values(header)
      .onConflictDoNothing({ target: journalEntries.idempotencyKey })
      .returning({ id: journalEntries.id });
    if (inserted.length === 0) return "duplicate";

    const rows: (typeof journalLines.$inferInsert)[] = [];
    for (const line of lines) {
      rows.push({
        id: uuidv7(),
        entryId: header.id,
        accountId: await this.accountId(line.account),
        direction: line.direction,
        amountCents: line.amount.cents,
      });
    }
    await tx.insert(journalLines).values(rows);
    return "inserted";
  }

  async courierBalance(courierId: string): Promise<CourierBalance> {
    const [row] = await this.executor
      .get()
      .select({
        // bigint llega como texto o número según el driver.
        net: sql<string | number>`coalesce(sum(case ${journalLines.direction} when 'debit' then ${journalLines.amountCents} else -${journalLines.amountCents} end), 0)`,
      })
      .from(journalLines)
      .innerJoin(accounts, eq(accounts.id, journalLines.accountId))
      .where(and(eq(accounts.kind, "courier_balance"), eq(accounts.ownerId, courierId)));
    const net = Number(row?.net ?? 0);
    const amount = Money.fromCents(Math.abs(net));
    if (!amount.ok) throw new Error(`Saldo inválido del repartidor ${courierId}: ${net}`);
    return { side: net > 0 ? "owes" : net < 0 ? "in_favor" : "settled", amount: amount.value };
  }

  async courierMovements(courierId: string, limit: number): Promise<CourierMovement[]> {
    const rows = await this.executor
      .get()
      .select({
        entryId: journalEntries.id,
        kind: journalEntries.kind,
        orderId: journalEntries.orderId,
        direction: journalLines.direction,
        amountCents: journalLines.amountCents,
        occurredAt: journalEntries.occurredAt,
      })
      .from(journalLines)
      .innerJoin(accounts, eq(accounts.id, journalLines.accountId))
      .innerJoin(journalEntries, eq(journalEntries.id, journalLines.entryId))
      .where(and(eq(accounts.kind, "courier_balance"), eq(accounts.ownerId, courierId)))
      .orderBy(desc(journalEntries.occurredAt), desc(journalEntries.id))
      .limit(limit);
    return rows.map(({ amountCents, ...row }) => {
      const amount = Money.fromCents(amountCents);
      if (!amount.ok) throw new Error(`Monto inválido en el asiento ${row.entryId}`);
      return { ...row, amount: amount.value };
    });
  }

  async courierOfEntry(idempotencyKey: string): Promise<string | null> {
    const [row] = await this.executor
      .get()
      .select({ courierId: accounts.ownerId })
      .from(journalEntries)
      .innerJoin(journalLines, eq(journalLines.entryId, journalEntries.id))
      .innerJoin(accounts, eq(accounts.id, journalLines.accountId))
      .where(and(eq(journalEntries.idempotencyKey, idempotencyKey), eq(accounts.kind, "courier_balance")));
    return row?.courierId ?? null;
  }

  /** La crea si es la primera vez que se usa; dos transacciones a la vez acaban en la misma fila. */
  private async accountId({ kind, ownerId }: AccountRef): Promise<string> {
    const tx = this.executor.requireTx();
    await tx.insert(accounts).values({ id: uuidv7(), kind, ownerId }).onConflictDoNothing();
    const [row] = await tx
      .select({ id: accounts.id })
      .from(accounts)
      .where(and(eq(accounts.kind, kind), ownerId === null ? isNull(accounts.ownerId) : eq(accounts.ownerId, ownerId)));
    if (!row) throw new Error(`No se pudo crear la cuenta ${kind}`);
    return row.id;
  }
}
