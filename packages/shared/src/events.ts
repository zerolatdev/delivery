import { z } from "zod";

// Eventos internos que no se pudieron procesar (p. ej. el asiento de una entrega). Solo administración.

/** `retrying`: falló y se volverá a intentar solo; `failed`: agotó los intentos y espera a una persona. */
export const failedEventStatusSchema = z.enum(["retrying", "failed"]);
export type FailedEventStatus = z.infer<typeof failedEventStatusSchema>;

export const failedEventSchema = z.object({
  id: z.uuid(),
  type: z.string(),
  /** Sobre qué es: «order» y su id, por ejemplo. El contenido del evento nunca se devuelve. */
  aggregateType: z.string(),
  aggregateId: z.string(),
  status: failedEventStatusSchema,
  attempts: z.int().nonnegative(),
  lastError: z.string().nullable(),
  occurredAt: z.iso.datetime({ offset: true }),
  /** `null` si ya no se reintenta solo. */
  nextAttemptAt: z.iso.datetime({ offset: true }).nullable(),
});
export type FailedEvent = z.infer<typeof failedEventSchema>;

/** GET /v1/admin/events/failed: primero los que esperan a una persona; hasta 100. */
export const failedEventsResponseSchema = z.object({
  failedCount: z.int().nonnegative(),
  retryingCount: z.int().nonnegative(),
  events: z.array(failedEventSchema),
});
export type FailedEventsResponse = z.infer<typeof failedEventsResponseSchema>;

/** POST /v1/admin/events/:id/retry y /v1/admin/events/failed/retry: cuántos volvieron a la cola. */
export const retryEventsResponseSchema = z.object({ requeued: z.int().nonnegative() });
export type RetryEventsResponse = z.infer<typeof retryEventsResponseSchema>;
