import { type ActiveDelivery, RELEASE_REASONS } from "@delivery/shared";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { formatMoney } from "@/features/catalog";
import { t } from "@/shared/lib/i18n/t";
import { openDirections } from "@/shared/lib/open-directions";
import { Button, Card, ReasonDialog, spacing, StatusPill, Text } from "@/shared/ui";
import { useOnlineAction } from "../api/deliveries";
import { deliveryErrorMessage } from "../model/delivery-error";

/** Entrega en curso (mockup «Repartidor-Entrega»): a dónde ir, cuánto cobrar y, antes del retiro, liberarla. */
export function ActiveDeliveryCard({ delivery: d }: { delivery: ActiveDelivery }) {
  const [releasing, setReleasing] = useState(false);
  const release = useOnlineAction(d.id);
  const pickedUp = d.status === "PICKED_UP";
  const address = [d.dropoff.neighborhood, d.dropoff.street].filter(Boolean).join(" · ");

  return (
    <View style={styles.gap}>
      <View style={styles.row}>
        <Text variant="label" style={styles.flex}>
          {t("courier.delivery.number", { code: d.orderId.slice(-4).toUpperCase() })}
        </Text>
        <StatusPill label={t(pickedUp ? "courier.delivery.onTheWay" : "courier.delivery.toPickup")} tone="brand" />
      </View>
      <Card>
        <Text tone="muted">{t("courier.delivery.pickupAt")}</Text>
        <Text variant="label">{d.merchantName}</Text>
        {!pickedUp && <Button label={t("courier.delivery.openMap")} variant="secondary" onPress={() => openDirections(d.pickup)} />}
      </Card>
      <Card>
        <Text tone="muted">{t("courier.delivery.dropoffAt")}</Text>
        {address !== "" && <Text variant="label">{address}</Text>}
        <Text>{d.dropoff.reference}</Text>
        <Button label={t("courier.delivery.openMap")} variant="secondary" onPress={() => openDirections(d.dropoff.location)} />
      </Card>
      <Card style={styles.row}>
        <Text style={styles.flex}>{t("courier.delivery.collect")}</Text>
        <Text variant="title">{formatMoney(d.cashToCollect.cents)}</Text>
      </Card>
      {!pickedUp && <Button label={t("courier.release.open")} variant="secondary" onPress={() => setReleasing(true)} />}
      <ReasonDialog
        visible={releasing}
        title={t("courier.release.title")}
        body={t("courier.release.body")}
        reasons={RELEASE_REASONS.map((r) => ({ value: r, label: t(`courier.release.reason.${r}`) }))}
        loading={release.isPending}
        error={release.isError ? t(deliveryErrorMessage(release.error)) : null}
        closeLabel={t("courier.release.keep")}
        onSelect={(reasonCode) => release.mutate({ kind: "release", body: { reasonCode } })}
        onClose={() => setReleasing(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap: { gap: spacing.md },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
});
