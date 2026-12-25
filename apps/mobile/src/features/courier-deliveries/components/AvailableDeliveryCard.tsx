import type { AvailableDelivery } from "@delivery/shared";
import { formatMoney } from "@/shared/lib/format-money";
import { t } from "@/shared/lib/i18n/t";
import { Button, Card, Notice, Text } from "@/shared/ui";
import { useOnlineAction } from "../api/deliveries";
import { deliveryErrorMessage } from "../model/delivery-error";
import { formatDistance } from "../model/format-distance";
import { payAtPickup } from "../model/pickup-payment";
import { CashRow } from "./CashRow";

/** Entrega por tomar: local, barrio y efectivo a cobrar. La dirección exacta llega al aceptar (minimización). */
export function AvailableDeliveryCard({ delivery: d }: { delivery: AvailableDelivery }) {
  const action = useOnlineAction(d.id);
  const payment = payAtPickup(d);
  return (
    <Card>
      <Text tone="muted">{t("courier.delivery.pickupAt")}</Text>
      <Text variant="label">{d.merchantName}</Text>
      <Text tone="muted">{t("courier.available.dropoff", { distance: formatDistance(d.distanceMeters) })}</Text>
      <Text variant="label">{d.dropoffNeighborhood ?? t("courier.available.noNeighborhood")}</Text>
      {payment && <CashRow label={t("courier.delivery.payStore")} amount={payment} />}
      <CashRow label={t("courier.delivery.collect")} amount={formatMoney(d.cashToCollect.cents)} />
      {action.isError && <Notice message={t(deliveryErrorMessage(action.error))} />}
      <Button label={t("courier.available.accept")} loading={action.isPending} onPress={() => action.mutate({ kind: "accept" })} />
    </Card>
  );
}
