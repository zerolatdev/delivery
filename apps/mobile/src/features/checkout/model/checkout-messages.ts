import type { CheckoutIssue } from "@delivery/shared";
import { ApiError, problemCode } from "@/shared/api-client/errors";
import type { MessageKey } from "@/shared/lib/i18n/es";

const ISSUES: Record<CheckoutIssue["code"], MessageKey> = {
  PRODUCT_NOT_FOUND: "checkout.issue.productNotFound",
  PRODUCT_UNAVAILABLE: "checkout.issue.productUnavailable",
  OPTION_UNAVAILABLE: "checkout.issue.optionUnavailable",
  INVALID_OPTION_SELECTION: "checkout.issue.invalidOptions",
  STORE_CLOSED: "checkout.issue.storeClosed",
  BELOW_MINIMUM_ORDER: "checkout.issue.belowMinimum",
  OUTSIDE_SERVICE_AREA: "checkout.issue.outsideServiceArea",
};

/** Texto por código (la app no muestra el mensaje del servidor tal cual). */
export const issueMessage = (issue: CheckoutIssue): MessageKey => ISSUES[issue.code] ?? "checkout.error.unexpected";

const ERRORS: Record<string, MessageKey> = {
  PRICE_CHANGED: "checkout.error.priceChanged",
  CHECKOUT_INVALID: "checkout.error.invalid",
  NOT_FOUND: "checkout.error.notFound",
  IDEMPOTENCY_KEY_REUSED: "checkout.error.unexpected",
};

export function checkoutErrorMessage(error: unknown): MessageKey {
  const code = problemCode(error);
  if (code && ERRORS[code]) return ERRORS[code];
  if (error instanceof ApiError && (error.kind === "network" || error.kind === "timeout")) return "checkout.error.network";
  return "checkout.error.unexpected";
}

/** Tras un fallo definitivo el próximo intento lleva otra clave; tras uno de red, la misma (evita pedidos duplicados). */
export const isDefinitiveFailure = (error: unknown): boolean => !(error instanceof ApiError && error.transient);
