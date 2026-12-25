import type { CourierCashEntry, CourierCashResponse } from "@delivery/shared";
import { formatMoney } from "@/shared/lib/format-money";
import { t } from "@/shared/lib/i18n/t";

export function balanceText({ side, balance }: Pick<CourierCashResponse, "side" | "balance">): string {
  const amount = formatMoney(balance.cents);
  if (side === "owes") return t("courier.cash.owes", { amount });
  return side === "in_favor" ? t("courier.cash.inFavor", { amount }) : t("courier.cash.settled");
}

/** Qué significa el saldo para el repartidor; en el tope, qué hacer para seguir trabajando. */
export function balanceHint({ side, limit, canAccept }: Pick<CourierCashResponse, "side" | "limit" | "canAccept">): string {
  if (!canAccept) return t("courier.cash.blocked");
  if (side === "owes") return t("courier.cash.owesHint", { limit: formatMoney(limit.cents) });
  return t(side === "in_favor" ? "courier.cash.inFavorHint" : "courier.cash.settledHint");
}

/** Con signo según lo que debe: «+» lo sube, «−» lo baja. */
export function entryAmount({ effect, amount }: Pick<CourierCashEntry, "effect" | "amount">): string {
  return `${effect === "increases_debt" ? "+" : "−"}${formatMoney(amount.cents)}`;
}
