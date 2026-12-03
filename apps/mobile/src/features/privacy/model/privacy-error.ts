import { ApiError } from "@/shared/api-client/errors";
import type { MessageKey } from "@/shared/lib/i18n/es";

/** Mensaje para la persona según el error del API. */
export function privacyErrorMessage(error: unknown): MessageKey {
  if (error instanceof ApiError && (error.kind === "network" || error.kind === "timeout")) return "privacy.error.network";
  return "privacy.error.unexpected";
}

/** Nombre del archivo compartido: fecha local sin hora, sin datos personales. */
export function exportFileTitle(exportedAt: string): string {
  return `mis-datos-${exportedAt.slice(0, 10)}.json`;
}
