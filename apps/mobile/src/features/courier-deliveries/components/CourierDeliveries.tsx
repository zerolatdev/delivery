import { ActivityIndicator, StyleSheet, View } from "react-native";
import { t } from "@/shared/lib/i18n/t";
import { Button, Notice, spacing, Text } from "@/shared/ui";
import { useAvailableDeliveries, useDismissLost, useMyDelivery } from "../api/deliveries";
import { ActiveDeliveryCard } from "./ActiveDeliveryCard";
import { AvailableDeliveryCard } from "./AvailableDeliveryCard";
import { QueueStatus } from "./QueueStatus";

/** Trabajo del repartidor en turno: su entrega en curso o, si no tiene, las que puede tomar. */
export function CourierDeliveries() {
  return (
    <View style={styles.gap}>
      <QueueStatus />
      <CurrentWork />
    </View>
  );
}

function CurrentWork() {
  const mine = useMyDelivery();
  const dismissLost = useDismissLost();

  if (mine.isPending) return <ActivityIndicator />;
  if (!mine.data) return <LoadError onRetry={() => void mine.refetch()} />;
  if (mine.data.delivery) return <ActiveDeliveryCard key={mine.data.delivery.id} delivery={mine.data.delivery} />;
  return (
    <View style={styles.gap}>
      {mine.data.lost && (
        <>
          <Notice tone="warning" message={t("courier.delivery.lost")} />
          <Button label={t("courier.delivery.lostOk")} variant="secondary" onPress={dismissLost} />
        </>
      )}
      <AvailableList />
    </View>
  );
}

function AvailableList() {
  const available = useAvailableDeliveries();
  if (available.isPending) return <ActivityIndicator />;
  if (!available.data) return <LoadError onRetry={() => void available.refetch()} />;
  if (available.data.length === 0) return <Text tone="muted">{t("courier.available.empty")}</Text>;
  return (
    <View style={styles.gap}>
      <Text variant="label">{t("courier.available.title")}</Text>
      {available.data.map((d) => (
        <AvailableDeliveryCard key={d.id} delivery={d} />
      ))}
    </View>
  );
}

function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <View style={styles.gap}>
      <Notice message={t("courier.delivery.error.load")} />
      <Button label={t("common.retry")} variant="secondary" onPress={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create({ gap: { gap: spacing.md } });
