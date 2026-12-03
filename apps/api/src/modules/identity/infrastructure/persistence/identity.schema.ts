import { ACCOUNT_STATUSES, CONSENT_PURPOSES, CONSENT_SOURCES, ROLE_STATUSES, ROLES } from "@delivery/shared";
import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  check,
  index,
  inet,
  pgSchema,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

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

// Solo inserción (trigger en la migración): el estado vigente es el último evento por propósito.
export const consents = identitySchema.table(
  "consents",
  {
    id: uuid("id").primaryKey(), // UUIDv7
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id),
    purpose: text("purpose", { enum: CONSENT_PURPOSES }).notNull(),
    granted: boolean("granted").notNull(),
    legalDocumentId: uuid("legal_document_id"), // referencia lógica a legal.legal_documents (sin FK entre schemas)
    legalDocumentHash: text("legal_document_hash"), // copia del hash: la prueba no depende de otro schema
    source: text("source", { enum: CONSENT_SOURCES }).notNull(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
  },
  (t) => [
    index("consents_account_idx").on(t.accountId, t.occurredAt, t.id),
    check("consents_purpose_ck", oneOf(t.purpose, CONSENT_PURPOSES)),
    check("consents_source_ck", oneOf(t.source, CONSENT_SOURCES)),
    check(
      "consents_legal_document_ck",
      sql`(${t.purpose} = 'marketing') = (${t.legalDocumentId} is null and ${t.legalDocumentHash} is null)`,
    ),
  ],
);

// Aparte de consents para poder borrarla al eliminar la cuenta sin tocar el ledger.
export const consentEvidence = identitySchema.table("consent_evidence", {
  consentId: uuid("consent_id")
    .primaryKey()
    .references(() => consents.id),
  ip: inet("ip"),
  userAgent: text("user_agent"),
});
