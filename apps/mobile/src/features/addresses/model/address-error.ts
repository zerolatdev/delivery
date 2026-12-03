import { ApiError, problemCode } from "@/shared/api-client/errors";
import type { MessageKey } from "@/shared/lib/i18n/es";

const BY_CODE: Record<string, MessageKey> = {
  OUTSIDE_SERVICE_AREA: "addresses.error.outsideServiceArea",
  ADDRESS_LIMIT_REACHED: "addresses.error.limitReached",
  INVALID_ADDRESS: "addresses.error.invalid",
  VALIDATION_FAILED: "addresses.error.invalid",
  NOT_FOUND: "addresses.error.notFound",
};

/** Mensaje para la persona según el error del API. */
export function addressErrorMessage(error: unknown): MessageKey {
  const code = problemCode(error);
  if (code && BY_CODE[code]) return BY_CODE[code];
  if (error instanceof ApiError && (error.kind === "network" || error.kind === "timeout")) return "addresses.error.network";
  return "addresses.error.unexpected";
}
