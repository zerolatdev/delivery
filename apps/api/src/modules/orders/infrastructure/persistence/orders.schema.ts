import { ORDER_ACTOR_TYPES, ORDER_EVENT_TYPES, ORDER_STATUSES, VERTICALS } from "@delivery/shared";
import { type AnyPgColumn, check, index, integer, jsonb, pgSchema, primaryKey, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { geographyPoint } from "../../../../platform/db/index.js";

export const ordersSchema = pgSchema("orders");

const oneOf = (column: AnyPgColumn, values: readonly string[]) =>
  sql`${column} in (${sql.raw(values.map((v) => `'${v}'`).join(", "))})`;
const cents = (name: string) => integer(name).notNull();
const at = (name: string) => timestamp(name, { withTimezone: true });

/** Sin la ubicación (va en `delivery_point`). Dato personal: ver retención en la LOPDP antes de borrar. */
export interface DeliveryAddressRecord {
  label: string;
  reference: string;
  street: string | null;
  neighborhood: string | null;
}

export interface OrderLineOptionRecord {
  optionId: string;
  name: string;
  priceDeltaCents: number;
}

// drizzle-kit pone el tipo calificado de geographyPoint entre comillas: al generar la migración hay que quitarlas a mano.
export const orders = ordersSchema.table(
  "orders",
  {
    id: uuid("id").primaryKey(),
    customerId: uuid("customer_id").notNull(), // ids de otros módulos: sin FK entre schemas
    storeId: uuid("store_id").notNull(),
    storeName: text("store_name").notNull(),
    vertical: text("vertical", { enum: VERTICALS }).notNull(),
    /** Solo la escribe DrizzleOrderRepository, junto con `order_events` (regla 12). */
    status: text("status", { enum: ORDER_STATUSES }).notNull(),
    seq: integer("seq").notNull(),
    paymentMethod: text("payment_method", { enum: ["cash"] }).notNull(),
    cashChangeForCents: integer("cash_change_for_cents"),
    subtotalCents: cents("subtotal_cents"),
    deliveryFeeCents: cents("delivery_fee_cents"),
    serviceFeeCents: cents("service_fee_cents"),
    discountCents: cents("discount_cents"),
    totalCents: cents("total_cents"),
    currency: text("currency").notNull().default("USD"),
    deliveryAddress: jsonb("delivery_address").$type<DeliveryAddressRecord>().notNull(),
    deliveryPoint: geographyPoint("delivery_point").notNull(),
    customerNote: text("customer_note"),
    merchantResponseDueAt: at("merchant_response_due_at"),
    estimatedReadyAt: at("estimated_ready_at"),
    idempotencyKey: text("idempotency_key").notNull(),
    requestHash: text("request_hash").notNull(),
    createdAt: at("created_at").notNull(),
    updatedAt: at("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("orders_customer_idempotency_uq").on(t.customerId, t.idempotencyKey),
    index("orders_store_status_idx").on(t.storeId, t.status, t.createdAt),
    // Mismo orden que la paginación (`order by created_at desc, id desc`): con NULLS LAST Postgres tendría que ordenar.
    index("orders_customer_created_idx").on(t.customerId, t.createdAt.desc().nullsFirst(), t.id.desc().nullsFirst()),
    // El poller de plazos solo mira pedidos sin responder.
    index("orders_response_due_idx").on(t.merchantResponseDueAt).where(sql`${t.status} = 'PLACED'`),
    check("orders_status_ck", oneOf(t.status, ORDER_STATUSES)),
    check("orders_vertical_ck", oneOf(t.vertical, VERTICALS)),
    check("orders_payment_method_ck", sql`${t.paymentMethod} = 'cash'`),
    check("orders_currency_ck", sql`${t.currency} = 'USD'`),
    check("orders_seq_ck", sql`${t.seq} >= 1`),
    check(
      "orders_amounts_ck",
      sql`${t.subtotalCents} >= 0 and ${t.deliveryFeeCents} >= 0 and ${t.serviceFeeCents} >= 0 and ${t.discountCents} >= 0 and ${t.totalCents} >= 0`,
    ),
    check(
      "orders_total_ck",
      sql`${t.totalCents} = ${t.subtotalCents} + ${t.deliveryFeeCents} + ${t.serviceFeeCents} - ${t.discountCents}`,
    ),
    check("orders_cash_change_ck", sql`${t.cashChangeForCents} is null or ${t.cashChangeForCents} >= ${t.totalCents}`),
  ],
);

/** Copia de cada producto pedido. Solo inserción (trigger en la migración). */
export const orderLines = ordersSchema.table(
  "order_lines",
  {
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id),
    lineNo: integer("line_no").notNull(),
    productId: uuid("product_id").notNull(),
    nameSnapshot: text("name_snapshot").notNull(),
    unitPriceCents: cents("unit_price_cents"),
    quantity: integer("quantity").notNull(),
    options: jsonb("options").$type<OrderLineOptionRecord[]>().notNull(),
    lineTotalCents: cents("line_total_cents"),
    note: text("note"),
  },
  (t) => [
    primaryKey({ columns: [t.orderId, t.lineNo] }),
    check("order_lines_quantity_ck", sql`${t.quantity} between 1 and 50`),
    check("order_lines_amounts_ck", sql`${t.unitPriceCents} >= 0 and ${t.lineTotalCents} >= 0`),
  ],
);

/** Línea de tiempo con valor de prueba: solo inserción (regla 13, trigger en la migración). */
export const orderEvents = ordersSchema.table(
  "order_events",
  {
    id: uuid("id").primaryKey(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id),
    seq: integer("seq").notNull(),
    type: text("type", { enum: ORDER_EVENT_TYPES }).notNull(),
    fromStatus: text("from_status", { enum: ORDER_STATUSES }),
    toStatus: text("to_status", { enum: ORDER_STATUSES }).notNull(),
    actorType: text("actor_type", { enum: ORDER_ACTOR_TYPES }).notNull(),
    actorId: uuid("actor_id"),
    reasonCode: text("reason_code"),
    note: text("note"),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    idempotencyKey: text("idempotency_key"),
    occurredAt: at("occurred_at").notNull(),
  },
  (t) => [
    uniqueIndex("order_events_seq_uq").on(t.orderId, t.seq),
    uniqueIndex("order_events_idempotency_uq").on(t.orderId, t.idempotencyKey),
    check("order_events_type_ck", oneOf(t.type, ORDER_EVENT_TYPES)),
    check("order_events_to_status_ck", oneOf(t.toStatus, ORDER_STATUSES)),
    check("order_events_actor_ck", oneOf(t.actorType, ORDER_ACTOR_TYPES)),
  ],
);
