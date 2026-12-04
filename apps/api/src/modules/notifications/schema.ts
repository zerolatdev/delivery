import { PUSH_PLATFORMS } from "@delivery/shared";
import { sql } from "drizzle-orm";
import { check, index, integer, pgSchema, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";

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

export const NOTIFICATION_STATUSES = ["sent", "failed", "no_devices"] as const;

/**
 * Registro operativo de avisos (no es prueba legal: no es solo inserción). Al eliminarse la cuenta,
 * account_id queda en null. Un aviso por (evento, plantilla, cuenta).
 */
export const notificationLog = notificationsSchema.table(
  "notification_log",
  {
    id: uuid("id").primaryKey(),
    eventId: uuid("event_id").notNull(),
    accountId: uuid("account_id"),
    templateKey: text("template_key").notNull(),
    status: text("status", { enum: NOTIFICATION_STATUSES }).notNull(),
    devices: integer("devices").notNull(), // a cuántos dispositivos se intentó enviar
    ticketId: text("ticket_id"),
    error: text("error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("notification_log_event_template_account_uq").on(t.eventId, t.templateKey, t.accountId),
    index("notification_log_account_id_idx").on(t.accountId),
    check("notification_log_status_ck", sql`${t.status} in ('sent', 'failed', 'no_devices')`),
  ],
);
