import { STORE_STATUSES, VERTICALS } from "@delivery/shared";
import {
  type AnyPgColumn,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgSchema,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { geographyPoint } from "../../../../platform/db/index.js";
import type { ScheduleSlot } from "../../domain/weekly-schedule.js";
import type { OptionGroupRecord } from "./option-groups.codec.js";

export const catalogSchema = pgSchema("catalog");

// Los enums de Drizzle sobre `text` no se validan en la base: el CHECK lo garantiza.
const oneOf = (column: AnyPgColumn, values: readonly string[]) =>
  sql`${column} in (${sql.raw(values.map((v) => `'${v}'`).join(", "))})`;

// drizzle-kit pone el tipo calificado de geographyPoint entre comillas: al generar la migración hay que quitarlas a mano.
export const stores = catalogSchema.table(
  "stores",
  {
    id: uuid("id").primaryKey(),
    ownerAccountId: uuid("owner_account_id").notNull(), // id de identity; sin FK entre schemas
    vertical: text("vertical", { enum: VERTICALS }).notNull(),
    status: text("status", { enum: STORE_STATUSES }).notNull(),
    name: text("name").notNull(),
    description: text("description"),
    location: geographyPoint("location").notNull(),
    prepTimeMinutes: integer("prep_time_minutes").notNull(),
    minimumOrderCents: integer("minimum_order_cents"),
    /** Franjas `{ weekday, opensAt, closesAt }`; es un value object del comercio, no se consulta por dentro. */
    schedule: jsonb("schedule").$type<ScheduleSlot[]>().notNull().default([]),
    pausedUntil: timestamp("paused_until", { withTimezone: true }),
    /** Sube con cada cambio del menú; la escribe solo el repositorio del menú. */
    menuVersion: integer("menu_version").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // Un comercio por cuenta en el MVP; se relaja cuando haya cadenas con sucursales (ADR de catalog).
    uniqueIndex("stores_owner_uq").on(t.ownerAccountId),
    check("stores_vertical_ck", oneOf(t.vertical, VERTICALS)),
    check("stores_status_ck", oneOf(t.status, STORE_STATUSES)),
    check("stores_minimum_order_ck", sql`${t.minimumOrderCents} >= 0`),
  ],
);

export const menuCategories = catalogSchema.table(
  "menu_categories",
  {
    id: uuid("id").primaryKey(),
    storeId: uuid("store_id")
      .notNull()
      .references(() => stores.id),
    name: text("name").notNull(),
    sortOrder: integer("sort_order").notNull(),
    visible: boolean("visible").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("menu_categories_store_idx").on(t.storeId, t.sortOrder)],
);

/** Productos y opciones no se borran: se archivan (auditoría; los pedidos guardan su propia copia). */
export const products = catalogSchema.table(
  "products",
  {
    id: uuid("id").primaryKey(),
    storeId: uuid("store_id")
      .notNull()
      .references(() => stores.id),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => menuCategories.id),
    name: text("name").notNull(),
    description: text("description"),
    priceCents: integer("price_cents").notNull(),
    available: boolean("available").notNull(),
    /** Atributos del rubro, validados por CatalogVerticalRules al escribir. */
    attributes: jsonb("attributes").$type<Record<string, unknown>>().notNull(),
    /** Grupos de opciones del agregado Product; se reemplazan completos con el producto. */
    optionGroups: jsonb("option_groups").$type<OptionGroupRecord[]>().notNull(),
    sortOrder: integer("sort_order").notNull(),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("products_store_live_idx").on(t.storeId).where(sql`archived_at is null`),
    check("products_price_ck", sql`${t.priceCents} >= 0`),
  ],
);
