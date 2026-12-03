import { pgSchema, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const customersSchema = pgSchema("customers");

export const customerProfiles = customersSchema.table("customer_profiles", {
  accountId: uuid("account_id").primaryKey(), // id de identity; sin FK entre schemas
  fullName: text("full_name").notNull(),
  phone: text("phone").notNull(), // E.164
  phoneVerifiedAt: timestamp("phone_verified_at", { withTimezone: true }), // null: no verificado (sin OTP aún)
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
