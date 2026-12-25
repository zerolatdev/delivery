import type { StoreSummaryDto } from "@delivery/shared";
import type { ReactElement } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from "react-native";
import { formatMoney } from "@/shared/lib/format-money";
import { t } from "@/shared/lib/i18n/t";
import { Button, colors, spacing, Text } from "@/shared/ui";
import { type DeliveryPoint, useStores } from "../api/catalog";
import { catalogErrorMessage } from "../model/catalog-error";
import { storeStatus } from "../model/store-status";

export interface StoreListProps {
  /** Punto de entrega del cliente (su dirección predeterminada). */
  readonly point: DeliveryPoint;
  readonly onOpenStore: (storeId: string) => void;
  /** Encabezado de la lista (dirección de entrega, accesos). */
  readonly header?: ReactElement;
}

function StoreCard({ store, onPress }: { store: StoreSummaryDto; onPress: () => void }) {
  const status = storeStatus(store, new Date());
  const details = [
    t("catalog.store.prepTime", { minutes: store.prepTimeMinutes }),
    store.deliveryFeeCents === null ? null : t("catalog.store.deliveryFee", { fee: formatMoney(store.deliveryFeeCents) }),
    store.minimumOrder ? t("catalog.store.minimumOrder", { amount: formatMoney(store.minimumOrder.cents) }) : null,
  ].filter(Boolean);
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={[styles.card, !store.isOpen && styles.closed]}>
      <Text variant="label">{store.name}</Text>
      {store.description && <Text tone="muted">{store.description}</Text>}
      <Text style={{ color: store.isOpen ? colors.success : colors.textMuted }}>{t(status.key, status.params)}</Text>
      <Text tone="muted">{details.join(" · ")}</Text>
      {store.deliveryFeeCents === null && <Text style={{ color: colors.danger }}>{t("catalog.store.outOfRange")}</Text>}
    </Pressable>
  );
}

export function StoreList({ point, onOpenStore, header }: StoreListProps) {
  const stores = useStores(point);

  if (stores.isPending) return <ActivityIndicator style={styles.center} />;
  if (stores.isError) {
    return (
      <View style={styles.center}>
        <Text tone="muted">{t(catalogErrorMessage(stores.error))}</Text>
        <Button label={t("common.retry")} variant="secondary" onPress={() => stores.refetch()} />
      </View>
    );
  }

  return (
    <FlatList
      data={stores.data}
      keyExtractor={(s) => s.id}
      contentContainerStyle={{ gap: spacing.md }}
      ListHeaderComponent={header}
      ListEmptyComponent={<Text tone="muted">{t("catalog.stores.empty")}</Text>}
      onRefresh={() => stores.refetch()}
      refreshing={stores.isRefetching}
      renderItem={({ item }) => <StoreCard store={item} onPress={() => onOpenStore(item.id)} />}
    />
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: "center", gap: spacing.md },
  card: { borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: spacing.md, gap: spacing.xs },
  closed: { opacity: 0.7 },
});
