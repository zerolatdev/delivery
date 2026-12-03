import { LEGAL_DOCUMENT_KINDS } from "@delivery/shared";
import { sql } from "drizzle-orm";
import { boolean, check, pgSchema, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

export const legalSchema = pgSchema("legal");

// Solo inserción (trigger en la migración): publicar una versión nueva = insertar otra fila.
export const legalDocuments = legalSchema.table(
  "legal_documents",
  {
    id: uuid("id").primaryKey(),
    kind: text("kind", { enum: LEGAL_DOCUMENT_KINDS }).notNull(),
    version: text("version").notNull(), // "0-borrador", "1.0"...
    isDraft: boolean("is_draft").notNull(),
    content: text("content").notNull(),
    contentHash: text("content_hash").notNull(), // sha256 hexadecimal de content
    publishedAt: timestamp("published_at", { withTimezone: true }).notNull(),
  },
  (t) => [
    uniqueIndex("legal_documents_kind_version_uq").on(t.kind, t.version),
    check("legal_documents_kind_ck", sql`${t.kind} in ('terms', 'privacy_policy')`),
  ],
);
