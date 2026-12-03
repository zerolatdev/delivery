import { sql } from "drizzle-orm";
import { bigint, check, index, integer, jsonb, pgSchema, smallint, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const platformSchema = pgSchema("platform");

// Los módulos no escriben esta tabla: llaman a OutboxWriter dentro de su UnitOfWork.
// Solo el relay actualiza las columnas de estado (available_at en adelante).
export const outboxEvents = platformSchema.table(
  "outbox_events",
  {
    id: uuid("id").primaryKey(),
    seq: bigint("seq", { mode: "bigint" }).generatedAlwaysAsIdentity().notNull().unique(),
    type: text("type").notNull(),
    version: smallint("version").notNull().default(1),
    aggregateType: text("aggregate_type").notNull(),
    aggregateId: text("aggregate_id").notNull(),
    payload: jsonb("payload").notNull(),
    correlationId: text("correlation_id"),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    availableAt: timestamp("available_at", { withTimezone: true }).notNull().defaultNow(),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    deadAt: timestamp("dead_at", { withTimezone: true }),
  },
  (t) => [
    check("outbox_type_format", sql`${t.type} ~ '^[a-z_]+\\.[a-z_]+$'`),
    index("outbox_pending_idx").on(t.seq).where(sql`${t.publishedAt} is null and ${t.deadAt} is null`),
  ],
);
