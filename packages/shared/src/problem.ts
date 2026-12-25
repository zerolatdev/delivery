import { z } from "zod";

/** Códigos genéricos que el API puede devolver en cualquier endpoint. Cada módulo agrega los suyos aquí. */
export const errorCodeSchema = z.enum([
  "BAD_REQUEST",
  "UNAUTHORIZED",
  "FORBIDDEN",
  "NOT_FOUND",
  "CONFLICT",
  "UNPROCESSABLE",
  "TOO_MANY_REQUESTS",
  "INTERNAL_ERROR",
  "SERVICE_UNAVAILABLE",
  "VALIDATION_FAILED",
  // Registro (identity, customers)
  "INVALID_EMAIL",
  "INVALID_PHONE",
  "INVALID_FULL_NAME",
  "EMAIL_REJECTED",
  "EMAIL_ALREADY_REGISTERED",
  "LEGAL_DOCUMENT_OUTDATED",
  "AUTH_PROVIDER_UNAVAILABLE",
  // Perfil de cliente
  "PROFILE_INCOMPLETE",
  // Cobertura
  "INVALID_COORDINATES",
  "OUTSIDE_SERVICE_AREA",
  "TOO_FAR",
  // Direcciones
  "INVALID_ADDRESS",
  "ADDRESS_LIMIT_REACHED",
  "IDEMPOTENCY_KEY_REUSED",
  // Pedidos
  "ORDER_NOT_FOUND",
  "ORDER_TRANSITION_NOT_ALLOWED",
  "ORDER_CLOSED",
  "CHECKOUT_INVALID",
  "PRICE_CHANGED",
  // Despacho
  "DELIVERY_NOT_FOUND",
  "DELIVERY_TRANSITION_NOT_ALLOWED",
  "ALREADY_ASSIGNED",
  "HAS_ACTIVE_DELIVERY",
  "COURIER_OFFLINE",
  "CASH_LIMIT_REACHED",
  // Finanzas
  "PAYMENT_EXCEEDS_BALANCE",
  "COURIER_NOT_FOUND",
  "NO_ACTIVE_DELIVERY",
  // Notificaciones
  "PUSH_DEVICE_CHALLENGE_INVALID",
]);

export type ErrorCode = z.infer<typeof errorCodeSchema>;

/**
 * Cuerpo de error (RFC 9457, `application/problem+json`). `code` es estable y la app ramifica
 * por él; se acepta cualquier código bien formado para que una app vieja no falle ante uno nuevo.
 */
export const problemDetailsSchema = z.object({
  type: z.string(),
  title: z.string(),
  status: z.number().int().min(400).max(599),
  code: z.string().regex(/^[A-Z][A-Z0-9_]*$/),
  detail: z.string().optional(),
  requestId: z.string(),
});

export type ProblemDetails = z.infer<typeof problemDetailsSchema>;
