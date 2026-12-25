import { ApiError, problemCode } from "@/shared/api-client/errors";
import type { MessageKey } from "@/shared/lib/i18n/es";

const BY_CODE: Record<string, MessageKey> = {
  ALREADY_ASSIGNED: "courier.delivery.error.taken",
  DELIVERY_NOT_FOUND: "courier.delivery.error.gone",
  DELIVERY_TRANSITION_NOT_ALLOWED: "courier.delivery.error.gone",
  COURIER_OFFLINE: "courier.delivery.error.offline",
  CASH_LIMIT_REACHED: "courier.delivery.error.cashLimit",
  HAS_ACTIVE_DELIVERY: "courier.delivery.error.hasActive",
};

export function deliveryErrorMessage(error: unknown): MessageKey {
  const known = BY_CODE[problemCode(error) ?? ""];
  if (known) return known;
  if (error instanceof ApiError && (error.kind === "network" || error.kind === "timeout")) return "courier.delivery.error.network";
  return "courier.delivery.error.unexpected";
}
