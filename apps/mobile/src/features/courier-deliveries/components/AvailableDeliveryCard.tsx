import type { AvailableDelivery } from "@delivery/shared";
import { StyleSheet, View } from "react-native";
import { formatMoney } from "@/shared/lib/format-money";
import { t } from "@/shared/lib/i18n/t";
import { Button, Card, Notice, spacing, Text } from "@/shared/ui";
import { useOnlineAction } from "../api/deliveries";
import { deliveryErrorMessage } from "../model/delivery-error";
import { formatDistance } from "../model/format-distance";

/** Entrega por tomar: local, barrio y efectivo a cobrar. La dirección exacta llega al aceptar (minimización). */
export function AvailableDeliveryCard({ delivery: d }: { delivery: AvailableDelivery }) {
  const action = useOnlineAction(d.id);
  return (
    <Card>
      <Text tone="muted">{t("courier.delivery.pickupAt")}</Text>
      <Text variant="label">{d.merchantName}</Text>
      <Text tone="muted">{t("courier.available.dropoff", { distance: formatDistance(d.distanceMeters) })}</Text>
      <Text variant="label">{d.dropoffNeighborhood ?? t("courier.available.noNeighborhood")}</Text>
      <View style={styles.row}>
        <Text tone="muted" style={styles.flex}>
          {t("courier.delivery.collect")}
        </Text>
        <Text variant="label">{formatMoney(d.cashToCollect.cents)}</Text>
      </View>
      {action.isError && <Notice message={t(deliveryErrorMessage(action.error))} />}
      <Button label={t("courier.available.accept")} loading={action.isPending} onPress={() => action.mutate({ kind: "accept" })} />
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
});
