import { z } from "zod";

/** Punto WGS 84 en grados decimales. Reutilizable por direcciones, pedidos y seguimiento. */
export const geoPointSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});
export type GeoPointDto = z.infer<typeof geoPointSchema>;

/** Par GeoJSON: longitud primero (RFC 7946). */
const positionSchema = z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]);

/** Anillo cerrado: al menos 4 posiciones y la última igual a la primera. */
const linearRingSchema = z
  .array(positionSchema)
  .min(4)
  .refine((ring) => ring[0]?.[0] === ring.at(-1)?.[0] && ring[0]?.[1] === ring.at(-1)?.[1], {
    message: "El anillo debe cerrarse",
  });

export const geoJsonPolygonSchema = z.object({
  type: z.literal("Polygon"),
  coordinates: z.array(linearRingSchema).min(1),
});

/** GET /v1/coverage/service-areas: zonas atendidas para dibujar en el mapa. */
export const serviceAreaSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  boundary: geoJsonPolygonSchema,
});
export const serviceAreasResponseSchema = z.object({ areas: z.array(serviceAreaSchema) });
export type ServiceAreasResponse = z.infer<typeof serviceAreasResponseSchema>;

/** POST /v1/coverage/quote */
export const deliveryQuoteRequestSchema = z.object({ pickup: geoPointSchema, dropoff: geoPointSchema });
export type DeliveryQuoteRequest = z.infer<typeof deliveryQuoteRequestSchema>;

export const deliveryQuoteResponseSchema = z.object({
  /** Tarifa en centavos de USD. */
  feeCents: z.int().nonnegative(),
  /** Distancia estimada por calle (línea recta × factor de desvío del área). */
  distanceMeters: z.int().nonnegative(),
  serviceAreaId: z.uuid(),
});
export type DeliveryQuoteResponse = z.infer<typeof deliveryQuoteResponseSchema>;
