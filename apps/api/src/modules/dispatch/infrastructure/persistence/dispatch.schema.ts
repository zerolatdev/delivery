import { DELIVERY_STATUSES } from "@delivery/shared";
import { sql } from "drizzle-orm";
import { type AnyPgColumn, check, index, integer, pgSchema, primaryKey, real, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { geographyPoint } from "../../../../platform/db/index.js";

export const dispatchSchema = pgSchema("dispatch");

const oneOf = (column: AnyPgColumn, values: readonly string[]) =>
  sql`${column} in (${sql.raw(values.map((v) => `'${v}'`).join(", "))})`;
const at = (name: string) => timestamp(name, { withTimezone: true });
const ACTOR_TYPES = ["courier", "system", "admin"] as const;

// drizzle-kit pone el tipo calificado de geographyPoint entre comillas: al generar la migración hay que quitarlas a mano.
export const deliveries = dispatchSchema.table(
  "deliveries",
  {
    id: uuid("id").primaryKey(),
    orderId: uuid("order_id").notNull(), // ids de otros módulos: sin FK entre schemas
    customerId: uuid("customer_id").notNull(),
    merchantName: text("merchant_name").notNull(),
    pickupPoint: geographyPoint("pickup_point").notNull(),
    dropoffPoint: geographyPoint("dropoff_point").notNull(),
    dropoffReference: text("dropoff_reference").notNull(),
    dropoffStreet: text("dropoff_street"),
    dropoffNeighborhood: text("dropoff_neighborhood"),
    cashToCollectCents: integer("cash_to_collect_cents").notNull(),
    merchantPayoutCents: integer("merchant_payout_cents"),
    /** Solo la escribe DrizzleDeliveryRepository, junto con `delivery_events` (regla 12). */
    status: text("status", { enum: DELIVERY_STATUSES }).notNull(),
    courierId: uuid("courier_id"),
    version: integer("version").notNull(),
    openedAt: at("opened_at").notNull(),
    assignedAt: at("assigned_at"),
    pickedUpAt: at("picked_up_at"),
    updatedAt: at("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("deliveries_order_id_uq").on(t.orderId),
    index("deliveries_open_idx").on(t.openedAt).where(sql`${t.status} = 'OPEN'`),
    // Capacidad 1: un repartidor no puede tener dos entregas en curso, ni siquiera por una carrera.
    uniqueIndex("deliveries_courier_active_uq").on(t.courierId).where(sql`${t.status} in ('ASSIGNED', 'PICKED_UP')`),
    check("deliveries_status_ck", oneOf(t.status, DELIVERY_STATUSES)),
    check("deliveries_cash_ck", sql`${t.cashToCollectCents} >= 0`),
    check("deliveries_payout_ck", sql`${t.merchantPayoutCents} >= 0`),
    // Abierta = sin repartidor; asignada en adelante = con repartidor (cancelada: cualquiera de los dos).
    check("deliveries_open_no_courier_ck", sql`${t.status} <> 'OPEN' or ${t.courierId} is null`),
    check(
      "deliveries_taken_has_courier_ck",
      sql`${t.status} not in ('ASSIGNED', 'PICKED_UP', 'DELIVERED', 'FAILED') or ${t.courierId} is not null`,
    ),
  ],
);

/** Línea de tiempo de la entrega. Solo inserción (trigger en la migración, regla 13). */
export const deliveryEvents = dispatchSchema.table(
  "delivery_events",
  {
    id: uuid("id").primaryKey(),
    deliveryId: uuid("delivery_id").notNull().references(() => deliveries.id),
    version: integer("version").notNull(),
    fromStatus: text("from_status", { enum: DELIVERY_STATUSES }),
    toStatus: text("to_status", { enum: DELIVERY_STATUSES }).notNull(),
    actorType: text("actor_type", { enum: ACTOR_TYPES }).notNull(),
    actorId: uuid("actor_id"),
    reasonCode: text("reason_code"),
    note: text("note"),
    idempotencyKey: text("idempotency_key"),
    occurredAt: at("occurred_at").notNull(),
  },
  (t) => [
    uniqueIndex("delivery_events_version_uq").on(t.deliveryId, t.version),
    uniqueIndex("delivery_events_idempotency_uq").on(t.deliveryId, t.idempotencyKey).where(sql`${t.idempotencyKey} is not null`),
    check("delivery_events_actor_ck", oneOf(t.actorType, ACTOR_TYPES)),
  ],
);

/** Turnos del repartidor: historial de cuándo estuvo disponible (se cierra, no se borra). */
export const availabilitySessions = dispatchSchema.table(
  "availability_sessions",
  {
    id: uuid("id").primaryKey(),
    courierId: uuid("courier_id").notNull(), // cuenta de identity con rol courier
    startedAt: at("started_at").notNull(),
    endedAt: at("ended_at"),
  },
  (t) => [
    // Un turno abierto por repartidor: dos "entrar en turno" simultáneos chocan en la base.
    uniqueIndex("availability_sessions_open_uq").on(t.courierId).where(sql`${t.endedAt} is null`),
    check("availability_sessions_range_ck", sql`${t.endedAt} is null or ${t.endedAt} >= ${t.startedAt}`),
  ],
);

/**
 * Ubicaciones del repartidor durante una entrega (D13). Dato personal: retención limitada (T3).
 * Clave natural (repartidor, hora del teléfono): reenviar un lote no duplica.
 */
export const courierPositions = dispatchSchema.table(
  "courier_positions",
  {
    courierId: uuid("courier_id").notNull(),
    recordedAt: at("recorded_at").notNull(),
    receivedAt: at("received_at").notNull(),
    deliveryId: uuid("delivery_id").notNull().references(() => deliveries.id),
    location: geographyPoint("location").notNull(),
    accuracyM: real("accuracy_m").notNull(),
    speedMps: real("speed_mps"),
    headingDeg: real("heading_deg"),
  },
  (t) => [
    primaryKey({ columns: [t.courierId, t.recordedAt] }),
    // Mismo orden que `order by recorded_at desc` (NULLS FIRST): así la última posición es la primera del índice.
    index("courier_positions_delivery_idx").on(t.deliveryId, t.recordedAt.desc().nullsFirst()),
    index("courier_positions_recorded_idx").on(t.recordedAt),
  ],
);
