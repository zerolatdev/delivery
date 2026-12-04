import { z } from "zod";
import { geoPointSchema } from "./coverage";
import { moneySchema } from "./money";

/** Rubros. La app debe tolerar valores nuevos (se agregan sin romper clientes viejos). */
export const VERTICALS = ["restaurant"] as const;
export const verticalSchema = z.enum(VERTICALS);
export type Vertical = z.infer<typeof verticalSchema>;

export const STORE_STATUSES = ["draft", "active", "suspended"] as const;
export const storeStatusSchema = z.enum(STORE_STATUSES);
export type StoreStatus = z.infer<typeof storeStatusSchema>;

/** Hora local de Ecuador continental (UTC−5), 24 h. */
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Formato HH:mm");

/** Franja de atención. `closesAt` menor que `opensAt` = cierra pasada la medianoche. 0 = domingo. */
export const scheduleSlotSchema = z.object({
  weekday: z.int().min(0).max(6),
  opensAt: hhmm,
  closesAt: hhmm,
});
export type ScheduleSlotDto = z.infer<typeof scheduleSlotSchema>;

const name = z.string().trim().min(2).max(80);
const description = z.string().trim().max(300).nullable();
const sortOrder = z.int().min(0).max(10_000);
const priceCents = z.int().min(0).max(100_000);

// ── Comercio (rol merchant) ──────────────────────────────────────────────

/** PUT /v1/merchant/store: crea el comercio de la cuenta (en borrador) o actualiza su perfil. */
export const upsertStoreRequestSchema = z.object({
  name,
  description,
  location: geoPointSchema,
  prepTimeMinutes: z.int().min(5).max(180),
  minimumOrderCents: priceCents.nullable(),
});
export type UpsertStoreRequest = z.infer<typeof upsertStoreRequestSchema>;

/** PUT /v1/merchant/store/schedule: reemplaza el horario completo. */
export const setScheduleRequestSchema = z.object({ slots: z.array(scheduleSlotSchema).max(21) });
export type SetScheduleRequest = z.infer<typeof setScheduleRequestSchema>;

/** PUT /v1/merchant/store/pause: deja de recibir pedidos por un rato («cocina saturada»). */
export const pauseStoreRequestSchema = z.object({ minutes: z.int().min(5).max(24 * 60) });
export type PauseStoreRequest = z.infer<typeof pauseStoreRequestSchema>;

export const merchantStoreSchema = z.object({
  id: z.uuid(),
  vertical: verticalSchema,
  status: storeStatusSchema,
  name: z.string(),
  description: z.string().nullable(),
  location: geoPointSchema,
  prepTimeMinutes: z.int(),
  minimumOrder: moneySchema.nullable(),
  schedule: z.array(scheduleSlotSchema),
  pausedUntil: z.iso.datetime().nullable(),
});
export type MerchantStoreDto = z.infer<typeof merchantStoreSchema>;
export const merchantStoreResponseSchema = z.object({ store: merchantStoreSchema });
export type MerchantStoreResponse = z.infer<typeof merchantStoreResponseSchema>;

/** PUT /v1/merchant/categories/:id (id generado por la app: el reintento no duplica). */
export const upsertCategoryRequestSchema = z.object({
  name: z.string().trim().min(1).max(50),
  sortOrder,
  visible: z.boolean(),
});
export type UpsertCategoryRequest = z.infer<typeof upsertCategoryRequestSchema>;

const optionInputSchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1).max(60),
  priceDeltaCents: priceCents,
  available: z.boolean(),
});

/** «Tamaño» (elige 1), «Extras» (0 a 3)… */
const optionGroupInputSchema = z
  .object({
    id: z.uuid(),
    name: z.string().trim().min(1).max(60),
    minSelect: z.int().min(0).max(20),
    maxSelect: z.int().min(1).max(20),
    options: z.array(optionInputSchema).min(1).max(20),
  })
  .refine((g) => g.minSelect <= g.maxSelect && g.maxSelect <= g.options.length, {
    message: "Debe cumplirse 0 ≤ mínimo ≤ máximo ≤ número de opciones",
  });

/** PUT /v1/merchant/products/:id: reemplaza el producto con sus grupos de opciones. */
export const upsertProductRequestSchema = z.object({
  categoryId: z.uuid(),
  name,
  description,
  priceCents,
  /** Atributos del rubro; cada rubro valida los suyos (restaurante: `spicyLevel`, `dietary`). */
  attributes: z.record(z.string(), z.unknown()),
  sortOrder,
  optionGroups: z.array(optionGroupInputSchema).max(10),
});
export type UpsertProductRequest = z.infer<typeof upsertProductRequestSchema>;

/** PATCH /v1/merchant/products/:id/availability: «agotado» o «disponible». */
export const setAvailabilityRequestSchema = z.object({ available: z.boolean() });
export type SetAvailabilityRequest = z.infer<typeof setAvailabilityRequestSchema>;

// ── Menú (público y del comercio) ────────────────────────────────────────

export const menuOptionSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  priceDelta: moneySchema,
  available: z.boolean(),
});
export const menuOptionGroupSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  minSelect: z.int(),
  maxSelect: z.int(),
  options: z.array(menuOptionSchema),
});
export const menuProductSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  description: z.string().nullable(),
  price: moneySchema,
  available: z.boolean(),
  attributes: z.record(z.string(), z.unknown()),
  optionGroups: z.array(menuOptionGroupSchema),
});
export type MenuProductDto = z.infer<typeof menuProductSchema>;
export const menuCategorySchema = z.object({
  id: z.uuid(),
  name: z.string(),
  /** En el menú público siempre `true`: las ocultas no se envían. */
  visible: z.boolean(),
  products: z.array(menuProductSchema),
});
export type MenuCategoryDto = z.infer<typeof menuCategorySchema>;

/** Comercio tal como lo ve el cliente. */
export const storeSummarySchema = z.object({
  id: z.uuid(),
  vertical: verticalSchema,
  name: z.string(),
  description: z.string().nullable(),
  isOpen: z.boolean(),
  /** Próxima apertura si está cerrado o en pausa; `null` si está abierto o no tiene horario. */
  nextOpensAt: z.iso.datetime().nullable(),
  prepTimeMinutes: z.int(),
  minimumOrder: moneySchema.nullable(),
  /** Tarifa de envío al punto consultado; `null` si no se envió punto o queda fuera de cobertura. */
  deliveryFeeCents: z.int().nullable(),
});
export type StoreSummaryDto = z.infer<typeof storeSummarySchema>;

/** GET /v1/stores?lat=&lng= (público). */
export const storeListQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
});
export const storeListResponseSchema = z.object({ stores: z.array(storeSummarySchema) });
export type StoreListResponse = z.infer<typeof storeListResponseSchema>;

/** GET /v1/stores/:id/menu (público) y GET /v1/merchant/menu. */
export const storeMenuResponseSchema = z.object({
  store: storeSummarySchema,
  categories: z.array(menuCategorySchema),
  /** Sube con cada cambio del menú; el checkout la usa para detectar precios viejos. */
  menuVersion: z.int().nonnegative(),
});
export type StoreMenuResponse = z.infer<typeof storeMenuResponseSchema>;
