import { randomUUID } from "expo-crypto";

/** Una clave por intento lógico (p. ej. un envío del formulario); los reintentos de red la reutilizan. */
export const newIdempotencyKey = (): string => randomUUID();
