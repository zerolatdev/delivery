import type { ActiveDelivery } from "@delivery/shared";
import { formatMoney } from "@/shared/lib/format-money";
import { t } from "@/shared/lib/i18n/t";

/**
 * Lo que el repartidor paga al local al recoger; `null` si no se conoce. Una entrega guardada en el
 * teléfono por una versión anterior no trae el dato: debe poder seguir sin señal.
 */
export function payAtPickup(delivery: { merchantPayout?: ActiveDelivery["merchantPayout"] }): string | null {
  return delivery.merchantPayout ? formatMoney(delivery.merchantPayout.cents) : null;
}

export function pickupLabel(delivery: { merchantPayout?: ActiveDelivery["merchantPayout"] }): string {
  const amount = payAtPickup(delivery);
  return amount ? t("courier.steps.paidAndPickedUp", { amount }) : t("courier.steps.pickedUp");
}
