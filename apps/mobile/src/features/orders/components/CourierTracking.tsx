import type { OrderDto } from "@delivery/shared";
import { StyleSheet, View } from "react-native";
import { t } from "@/shared/lib/i18n/t";
import { MarkersMap, Notice, spacing, Text } from "@/shared/ui";
import { useOrderTracking } from "../api/orders";
import { courierView } from "../model/courier-tracking";

/** Repartidor y mapa del seguimiento. Si la consulta falla no muestra nada: el estado del pedido sigue arriba. */
export function CourierTracking({ order, focused }: { order: OrderDto; focused: boolean }) {
  const tracking = useOrderTracking(order.id, order.status, focused);
  const view = tracking.data ? courierView(tracking.data, tracking.dataUpdatedAt) : null;
  if (!view) return null;
  if (!view.map) return view.message && <Notice tone="brand" message={t(view.message)} />;

  const { courier, eta, staleMinutes } = view.map;
  return (
    <View style={styles.gap}>
      {eta && <Text variant="label">{t("orders.tracking.eta", eta)}</Text>}
      <MarkersMap
        markers={[
          { id: "courier", at: courier, label: t("orders.tracking.courier"), tone: "primary" },
          { id: "dropoff", at: order.deliveryAddress.location, label: order.deliveryAddress.label, tone: "success" },
        ]}
      />
      <Text tone="muted">{t("orders.tracking.legend")}</Text>
      {staleMinutes !== null && <Notice tone="warning" message={t("orders.tracking.stale", { minutes: staleMinutes })} />}
    </View>
  );
}

const styles = StyleSheet.create({ gap: { gap: spacing.sm } });
