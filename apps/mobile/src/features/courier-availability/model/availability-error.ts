import { ApiError, problemCode } from "@/shared/api-client/errors";
import type { MessageKey } from "@/shared/lib/i18n/es";

export function availabilityErrorMessage(error: unknown): MessageKey {
  if (problemCode(error) === "HAS_ACTIVE_DELIVERY") return "courier.shift.error.activeDelivery";
  if (error instanceof ApiError && (error.kind === "network" || error.kind === "timeout")) return "courier.shift.error.network";
  return "courier.shift.error.unexpected";
}
