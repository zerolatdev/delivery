import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { v7 as uuidv7 } from "uuid";
import type { DbExecutor } from "../../../../platform/db/index.js";
import { Money } from "../../../../shared-kernel/index.js";
import type { AccountRef } from "../../domain/account.js";
import type { JournalEntry, JournalLine } from "../../domain/journal-entry.js";
import type { CourierBalance, CourierMovement, JournalRepository, OpenCourierBalance } from "../../domain/ports/journal.repository.js";
import { accounts, journalEntries, journalLines } from "./finance.schema.js";

/** Débitos menos créditos. bigint llega como texto o número según el driver. */
const netCents = sql<string | number>`coalesce(sum(case ${journalLines.direction} when 'debit' then ${journalLines.amountCents} else -${journalLines.amountCents} end), 0)`;

function toBalance(value: string | number): CourierBalance {
  const net = Number(value);
  const amount = Money.fromCents(Math.abs(net));
  if (!amount.ok) throw new Error(`Saldo inválido en finance: ${value}`);
  return { side: net > 0 ? "owes" : net < 0 ? "in_favor" : "settled", amount: amount.value };
}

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
      .select({ net: netCents })
      .from(journalLines)
      .innerJoin(accounts, eq(accounts.id, journalLines.accountId))
      .where(and(eq(accounts.kind, "courier_balance"), eq(accounts.ownerId, courierId)));
    return toBalance(row?.net ?? 0);
  }

  async openCourierBalances(): Promise<OpenCourierBalance[]> {
    const rows = await this.executor
      .get()
      .select({ courierId: accounts.ownerId, net: netCents })
      .from(journalLines)
      .innerJoin(accounts, eq(accounts.id, journalLines.accountId))
      .where(eq(accounts.kind, "courier_balance"))
      .groupBy(accounts.ownerId)
      .having(sql`${netCents} <> 0`)
      .orderBy(desc(netCents));
    return rows.flatMap(({ courierId, net }) => (courierId ? [{ courierId, ...toBalance(net) }] : []));
  }

  async lockCourier(courierId: string): Promise<void> {
    const id = await this.accountId({ kind: "courier_balance", ownerId: courierId });
    await this.executor.requireTx().select({ id: accounts.id }).from(accounts).where(eq(accounts.id, id)).for("update");
  }

  async findCourierLine(idempotencyKey: string): Promise<Pick<JournalLine, "direction" | "amount"> | null> {
    const [row] = await this.executor
      .get()
      .select({ direction: journalLines.direction, amountCents: journalLines.amountCents })
      .from(journalEntries)
      .innerJoin(journalLines, eq(journalLines.entryId, journalEntries.id))
      .innerJoin(accounts, eq(accounts.id, journalLines.accountId))
      .where(and(eq(journalEntries.idempotencyKey, idempotencyKey), eq(accounts.kind, "courier_balance")));
    if (!row) return null;
    const amount = Money.fromCents(row.amountCents);
    if (!amount.ok) throw new Error(`Monto inválido en el asiento ${idempotencyKey}`);
    return { direction: row.direction, amount: amount.value };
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
