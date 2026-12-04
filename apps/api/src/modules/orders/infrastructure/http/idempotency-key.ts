import { IDEMPOTENCY_KEY_HEADER, idempotencyKeySchema } from "@delivery/shared";
import { DomainHttpError } from "../../../../platform/http/index.js";
import { domainError } from "../../../../shared-kernel/index.js";

/** Valida la cabecera; `required: false` para acciones donde es opcional (sin ella no se reconocen reintentos). */
export function idempotencyKey(raw: string | undefined, required: true): string;
export function idempotencyKey(raw: string | undefined, required: false): string | null;
export function idempotencyKey(raw: string | undefined, required: boolean): string | null {
  if (raw === undefined && !required) return null;
  const parsed = idempotencyKeySchema.safeParse(raw);
  if (parsed.success) return parsed.data;
  throw new DomainHttpError(domainError("invalid", "VALIDATION_FAILED", `Falta o es inválida la cabecera ${IDEMPOTENCY_KEY_HEADER}`));
}
