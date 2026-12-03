import { sql } from "drizzle-orm";
import { boolean, index, pgSchema, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { geographyPoint } from "../../../../platform/db/index.js";

export const customersSchema = pgSchema("customers");

export const customerProfiles = customersSchema.table("customer_profiles", {
  accountId: uuid("account_id").primaryKey(), // id de identity; sin FK entre schemas
  fullName: text("full_name").notNull(),
  phone: text("phone").notNull(), // E.164
  phoneVerifiedAt: timestamp("phone_verified_at", { withTimezone: true }), // null: no verificado (sin OTP aún)
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// drizzle-kit pone el tipo calificado de geographyPoint entre comillas: al generar la migración hay que quitarlas a mano.
export const addresses = customersSchema.table(
  "addresses",
  {
    id: uuid("id").primaryKey(),
    accountId: uuid("account_id").notNull(), // id de identity; sin FK entre schemas
    label: text("label").notNull(),
    location: geographyPoint("location").notNull(),
    reference: text("reference").notNull(),
    street: text("street"),
    neighborhood: text("neighborhood"),
    isDefault: boolean("is_default").notNull().default(false),
    /** Idempotency-Key del POST que la creó (regla 11). */
    idempotencyKey: text("idempotency_key").notNull(),
    /** sha256 del cuerpo normalizado: la misma clave con otros datos se rechaza. */
    idempotencyFingerprint: text("idempotency_fingerprint").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }), // borrado lógico
  },
  (t) => [
    index("addresses_account_live_idx").on(t.accountId).where(sql`deleted_at is null`),
    // Garantía final de "una sola predeterminada" aunque dos requests compitan.
    uniqueIndex("addresses_one_default_uq").on(t.accountId).where(sql`is_default and deleted_at is null`),
    uniqueIndex("addresses_idempotency_uq").on(t.accountId, t.idempotencyKey),
  ],
);
