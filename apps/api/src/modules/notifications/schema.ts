import { PUSH_PLATFORMS } from "@delivery/shared";
import { sql } from "drizzle-orm";
import { check, index, pgSchema, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const notificationsSchema = pgSchema("notifications");

/** Un token por dispositivo; pertenece a la cuenta con la sesión abierta en ese dispositivo. */
export const pushDevices = notificationsSchema.table(
  "push_devices",
  {
    token: text("token").primaryKey(),
    accountId: uuid("account_id").notNull(),
    /** Generado por la app una vez por instalación: prueba de que quien registra tiene el dispositivo. */
    installationId: uuid("installation_id").notNull(),
    platform: text("platform", { enum: PUSH_PLATFORMS }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("push_devices_account_id_idx").on(t.accountId),
    check("push_devices_platform_ck", sql`${t.platform} in ('ios', 'android')`),
  ],
);
