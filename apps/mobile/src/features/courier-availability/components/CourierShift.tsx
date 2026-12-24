import type { ReactNode } from "react";
import { ActivityIndicator, StyleSheet, Switch, View } from "react-native";
import { clockTime } from "@/features/orders";
import { t } from "@/shared/lib/i18n/t";
import { Button, Card, colors, Notice, spacing, Text } from "@/shared/ui";
import { useAvailability, useSetAvailability } from "../api/availability";
import { availabilityErrorMessage } from "../model/availability-error";

/** Turno del repartidor (mockup «Repartidor-Oferta»): interruptor arriba y, en turno, el contenido de `children`. */
export function CourierShift({ children }: { children: ReactNode }) {
  const availability = useAvailability();
  const change = useSetAvailability();

  if (availability.isPending) return <ActivityIndicator style={styles.flex} />;
  // Con un dato previo se sigue mostrando: una consulta fallida no saca al repartidor de su entrega.
  if (!availability.data) {
    return (
      <View style={styles.content}>
        <Notice message={t("courier.shift.error.load")} />
        <Button label={t("common.retry")} variant="secondary" onPress={() => void availability.refetch()} />
      </View>
    );
  }

  const { online, onlineSince } = availability.data;
  return (
    <View style={styles.content}>
      <Card style={styles.header}>
        <View style={styles.flex}>
          <Text variant="label">{t(online ? "courier.shift.online" : "courier.shift.offline")}</Text>
          {onlineSince && <Text tone="muted">{t("courier.shift.since", { time: clockTime(onlineSince) })}</Text>}
        </View>
        <Switch
          accessibilityLabel={t("courier.shift.toggle")}
          value={online}
          disabled={change.isPending}
          onValueChange={(next) => change.mutate({ online: next })}
          trackColor={{ true: colors.success, false: colors.textMuted }}
        />
      </Card>
      {change.isError && <Notice message={t(availabilityErrorMessage(change.error))} />}
      {online ? (
        children
      ) : (
        <Card>
          <Text variant="label">{t("courier.shift.offlineTitle")}</Text>
          <Text tone="muted">{t("courier.shift.offlineBody")}</Text>
          <Button label={t("courier.shift.goOnline")} loading={change.isPending} onPress={() => change.mutate({ online: true })} />
        </Card>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { gap: spacing.md },
  header: { flexDirection: "row", alignItems: "center" },
});
