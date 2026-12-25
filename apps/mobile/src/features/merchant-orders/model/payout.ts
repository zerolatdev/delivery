import type { OrderPayoutResponse } from "@delivery/shared";
import { formatMoney } from "@/shared/lib/format-money";
import { t } from "@/shared/lib/i18n/t";

const POLL_MS = 5_000;

export interface PayoutText {
  title: string;
  detail: string;
}

/** Lo que el comercio recibe del repartidor; `null` mientras no se conoce. */
export function payoutText(payout: OrderPayoutResponse["payout"] | undefined): PayoutText | null {
  if (!payout) return null;
  return {
    title: t("merchant.orders.payout", { amount: formatMoney(payout.amount.cents) }),
    detail: t("merchant.orders.payoutDetail", { subtotal: formatMoney(payout.subtotal.cents), commission: formatMoney(payout.commission.cents) }),
  };
}

/** Se calcula segundos después de aceptar: se vuelve a consultar hasta tenerlo; después ya no cambia. */
export function payoutPolling(payout: OrderPayoutResponse["payout"] | undefined): number | false {
  return payout ? false : POLL_MS;
}
