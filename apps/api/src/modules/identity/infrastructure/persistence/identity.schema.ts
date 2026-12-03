import { ACCOUNT_STATUSES, ROLE_STATUSES, ROLES } from "@delivery/shared";
import { sql } from "drizzle-orm";
import { type AnyPgColumn, check, pgSchema, primaryKey, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

export const identitySchema = pgSchema("identity");

// Los enums de Drizzle sobre `text` no se validan en la base: el CHECK lo garantiza.
const oneOf = (column: AnyPgColumn, values: readonly string[]) =>
  sql`${column} in (${sql.raw(values.map((v) => `'${v}'`).join(", "))})`;

export const accounts = identitySchema.table(
  "accounts",
  {
    id: uuid("id").primaryKey(), // = id del usuario en Supabase Auth
    email: text("email"), // null tras eliminar la cuenta
    status: text("status", { enum: ACCOUNT_STATUSES }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    activatedAt: timestamp("activated_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("accounts_email_uq").on(t.email), // los NULL no chocan
    check("accounts_status_ck", oneOf(t.status, ACCOUNT_STATUSES)),
  ],
);

export const accountRoles = identitySchema.table(
  "account_roles",
  {
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id),
    role: text("role", { enum: ROLES }).notNull(),
    status: text("status", { enum: ROLE_STATUSES }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    decidedBy: uuid("decided_by"),
  },
  (t) => [
    primaryKey({ columns: [t.accountId, t.role] }),
    check("account_roles_role_ck", oneOf(t.role, ROLES)),
    check("account_roles_status_ck", oneOf(t.status, ROLE_STATUSES)),
  ],
);
