import { sql } from "drizzle-orm";
import { type AnyPgColumn, check, index, integer, pgSchema, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";

export const financeSchema = pgSchema("finance");

const oneOf = (column: AnyPgColumn, values: readonly string[]) =>
  sql`${column} in (${sql.raw(values.map((v) => `'${v}'`).join(", "))})`;
const at = (name: string) => timestamp(name, { withTimezone: true });

const ACCOUNT_KINDS = [
  "courier_balance",
  "food_in_transit",
  "commission_revenue",
  "failed_delivery_loss",
  "manual_adjustments",
  "platform_cash",
] as const;
const ENTRY_KINDS = ["order_picked_up", "order_delivered", "delivery_failed", "courier_payment", "adjustment"] as const;
const DIRECTIONS = ["debit", "credit"] as const;

/** Se crean la primera vez que se usan. Sin columna de saldo: se calcula con las líneas. */
export const accounts = financeSchema.table(
  "accounts",
  {
    id: uuid("id").primaryKey(),
    kind: text("kind", { enum: ACCOUNT_KINDS }).notNull(),
    ownerId: uuid("owner_id"), // cuenta de identity con rol courier; null = plataforma
    createdAt: at("created_at").notNull().defaultNow(),
  },
  (t) => [
    unique("accounts_kind_owner_uq").on(t.kind, t.ownerId).nullsNotDistinct(),
    check("accounts_kind_ck", oneOf(t.kind, ACCOUNT_KINDS)),
    check("accounts_owner_ck", sql`(${t.kind} = 'courier_balance') = (${t.ownerId} is not null)`),
  ],
);

/** Solo inserción (triggers en la migración, regla 13): un error se corrige con otro asiento. */
export const journalEntries = financeSchema.table(
  "journal_entries",
  {
    id: uuid("id").primaryKey(),
    kind: text("kind", { enum: ENTRY_KINDS }).notNull(),
    idempotencyKey: text("idempotency_key").notNull().unique("journal_entries_idempotency_uq"),
    orderId: uuid("order_id"),
    note: text("note"),
    createdBy: uuid("created_by"),
    occurredAt: at("occurred_at").notNull(),
    recordedAt: at("recorded_at").notNull().defaultNow(),
  },
  (t) => [check("journal_entries_kind_ck", oneOf(t.kind, ENTRY_KINDS))],
);

/** Solo inserción. Un trigger diferido comprueba al confirmar que cada asiento cuadra. */
export const journalLines = financeSchema.table(
  "journal_lines",
  {
    id: uuid("id").primaryKey(),
    entryId: uuid("entry_id").notNull().references(() => journalEntries.id),
    accountId: uuid("account_id").notNull().references(() => accounts.id),
    direction: text("direction", { enum: DIRECTIONS }).notNull(),
    amountCents: integer("amount_cents").notNull(),
  },
  (t) => [
    index("journal_lines_entry_idx").on(t.entryId),
    index("journal_lines_account_idx").on(t.accountId),
    check("journal_lines_direction_ck", oneOf(t.direction, DIRECTIONS)),
    check("journal_lines_amount_ck", sql`${t.amountCents} > 0`),
  ],
);
