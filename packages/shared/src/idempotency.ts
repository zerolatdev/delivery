import { z } from "zod";

/** Cabecera de las mutaciones que la app puede reintentar (regla 11). La app genera un UUID por intento lógico. */
export const IDEMPOTENCY_KEY_HEADER = "Idempotency-Key";
export const idempotencyKeySchema = z.string().trim().min(8).max(128);
