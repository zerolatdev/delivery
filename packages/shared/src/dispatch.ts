import { z } from "zod";
import { geoPointSchema } from "./coverage";
import { moneySchema } from "./money";

// Despacho (decisiones D3 y D9): la entrega se abre cuando el comercio acepta el pedido y la toma
// el primer repartidor en turno que la acepta. Las acciones del repartidor van por dispatch, que
// avisa a orders.

/** Terminales: DELIVERED, FAILED, CANCELLED. ASSIGNED → OPEN cuando el repartidor se libera antes del retiro. */
export const DELIVERY_STATUSES = ["OPEN", "ASSIGNED", "PICKED_UP", "DELIVERED", "FAILED", "CANCELLED"] as const;
export const deliveryStatusSchema = z.enum(DELIVERY_STATUSES);
export type DeliveryStatus = z.infer<typeof deliveryStatusSchema>;

// ── Turno del repartidor ─────────────────────────────────────────────────

/** PUT /v1/courier/me/availability: idempotente (repetir el mismo valor no abre otro turno). */
export const setCourierAvailabilityRequestSchema = z.object({ online: z.boolean() });
export type SetCourierAvailabilityRequest = z.infer<typeof setCourierAvailabilityRequestSchema>;

export const courierAvailabilityResponseSchema = z.object({
  online: z.boolean(),
  /** Inicio del turno abierto; null si está fuera de turno. */
  onlineSince: z.iso.datetime({ offset: true }).nullable(),
});
export type CourierAvailabilityResponse = z.infer<typeof courierAvailabilityResponseSchema>;

/**
 * Lo que el repartidor paga al local al recoger (comida menos comisión). `null` en entregas anteriores
 * a este campo; se admite que falte porque el teléfono guarda la entrega en curso para usarla sin señal.
 */
const merchantPayoutSchema = moneySchema.nullable().default(null);

// ── Entregas ─────────────────────────────────────────────────────────────

/**
 * GET /v1/courier/deliveries/available. Antes de aceptar, el repartidor ve el local, el barrio de
 * destino y la distancia, no la dirección exacta (minimización).
 */
export const availableDeliverySchema = z.object({
  id: z.uuid(),
  merchantName: z.string(),
  pickup: geoPointSchema,
  dropoffNeighborhood: z.string().nullable(),
  /** Distancia en línea recta del local al destino. */
  distanceMeters: z.int().nonnegative(),
  /** Lo que el repartidor cobra al cliente en efectivo. */
  cashToCollect: moneySchema,
  merchantPayout: merchantPayoutSchema,
  openedAt: z.iso.datetime({ offset: true }),
});
export type AvailableDelivery = z.infer<typeof availableDeliverySchema>;

export const availableDeliveriesResponseSchema = z.object({ deliveries: z.array(availableDeliverySchema) });
export type AvailableDeliveriesResponse = z.infer<typeof availableDeliveriesResponseSchema>;

/** La entrega en curso del repartidor (tras aceptarla), con la dirección completa. */
export const activeDeliverySchema = z.object({
  id: z.uuid(),
  orderId: z.uuid(),
  status: deliveryStatusSchema,
  merchantName: z.string(),
  pickup: geoPointSchema,
  dropoff: z.object({
    location: geoPointSchema,
    reference: z.string(),
    street: z.string().nullable(),
    neighborhood: z.string().nullable(),
  }),
  cashToCollect: moneySchema,
  merchantPayout: merchantPayoutSchema,
  assignedAt: z.iso.datetime({ offset: true }),
  pickedUpAt: z.iso.datetime({ offset: true }).nullable(),
});
export type ActiveDelivery = z.infer<typeof activeDeliverySchema>;

/** GET /v1/courier/me/delivery y respuesta de las acciones sobre la entrega. */
export const courierDeliveryResponseSchema = z.object({ delivery: activeDeliverySchema.nullable() });
export type CourierDeliveryResponse = z.infer<typeof courierDeliveryResponseSchema>;

/** POST /v1/courier/deliveries/:id/release: soltar la entrega antes del retiro; vuelve a quedar abierta. */
export const RELEASE_REASONS = ["VEHICLE_PROBLEM", "EMERGENCY", "OTHER"] as const;
export const releaseDeliveryRequestSchema = z.object({
  reasonCode: z.enum(RELEASE_REASONS),
  note: z.string().trim().min(1).max(280).optional(),
});
export type ReleaseDeliveryRequest = z.infer<typeof releaseDeliveryRequestSchema>;

// ── Ubicación del repartidor (D13: solo durante una entrega en curso) ───

/** Una lectura del GPS del teléfono. `recordedAt` es la hora del dispositivo. */
export const positionFixSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  accuracyM: z.number().nonnegative(),
  recordedAt: z.iso.datetime({ offset: true }),
  speedMps: z.number().nonnegative().optional(),
  headingDeg: z.number().min(0).max(360).optional(),
});
export type PositionFixDto = z.infer<typeof positionFixSchema>;

/** POST /v1/courier/me/positions: lote acumulado sin señal; repetirlo no duplica (clave natural). */
export const positionBatchRequestSchema = z.object({ fixes: z.array(positionFixSchema).min(1).max(50) });
export type PositionBatchRequest = z.infer<typeof positionBatchRequestSchema>;

/** Cuántas se guardaron y cuántas se descartaron por calidad (la app no necesita reenviarlas). */
export const positionBatchResponseSchema = z.object({
  accepted: z.int().nonnegative(),
  rejected: z.object({ inaccurate: z.int().nonnegative(), clockAhead: z.int().nonnegative() }),
});
export type PositionBatchResponse = z.infer<typeof positionBatchResponseSchema>;

/**
 * GET /v1/orders/:id/tracking (cliente dueño del pedido). La posición solo aparece con el pedido en
 * camino (PICKED_UP); antes se muestra el estado sin mapa. `stale`: sin lecturas recientes.
 * `etaSeconds` es aproximado: la app lo muestra como rango, nunca exacto.
 */
export const orderTrackingResponseSchema = z.object({
  status: deliveryStatusSchema,
  position: z.object({ location: geoPointSchema, recordedAt: z.iso.datetime({ offset: true }) }).nullable(),
  stale: z.boolean(),
  etaSeconds: z.int().nonnegative().nullable(),
});
export type OrderTrackingResponse = z.infer<typeof orderTrackingResponseSchema>;
