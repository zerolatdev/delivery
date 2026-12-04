import { ApiError, problemCode } from "@/shared/api-client/errors";
import type { MessageKey } from "@/shared/lib/i18n/es";

/** Mensaje para la persona según el error del API. */
export function catalogErrorMessage(error: unknown): MessageKey {
  const code = problemCode(error);
  if (code === "STORE_NOT_FOUND" || code === "NOT_FOUND") return "catalog.error.storeNotFound";
  if (error instanceof ApiError && (error.kind === "network" || error.kind === "timeout")) return "catalog.error.network";
  return "catalog.error.unexpected";
}
