import type { CourierCashEntry } from "@delivery/shared";
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from "react-native";
import { clockTime, shortDate } from "@/features/orders";
import { t } from "@/shared/lib/i18n/t";
import { Button, Card, Notice, spacing, Text } from "@/shared/ui";
import { useCourierCash } from "../api/courier-cash";
import { balanceHint, balanceText, entryAmount } from "../model/cash-summary";

/** «Mi efectivo»: cuánto debe o tiene a favor el repartidor y de dónde sale. */
export function CourierCash() {
  const query = useCourierCash();
  if (query.isPending) return <ActivityIndicator style={styles.center} />;
  const cash = query.data;
  if (!cash) {
    return (
      <View style={styles.gap}>
        <Notice message={t("courier.cash.error")} />
        <Button label={t("common.retry")} variant="secondary" onPress={() => void query.refetch()} />
      </View>
    );
  }
  return (
    <FlatList
      data={cash.entries}
      keyExtractor={(e) => e.id}
      contentContainerStyle={styles.gap}
      refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} />}
      ListHeaderComponent={
        <View style={styles.gap}>
          <Text variant="title">{t("courier.cash.title")}</Text>
          {query.isError && <Notice tone="warning" message={t("courier.cash.stale")} />}
          <Card>
            <Text variant="title">{balanceText(cash)}</Text>
            {cash.canAccept ? <Text tone="muted">{balanceHint(cash)}</Text> : <Notice message={balanceHint(cash)} />}
          </Card>
          <Text variant="label">{t("courier.cash.entries")}</Text>
        </View>
      }
      ListEmptyComponent={<Text tone="muted">{t("courier.cash.empty")}</Text>}
      renderItem={({ item }) => <EntryRow entry={item} />}
    />
  );
}

function EntryRow({ entry }: { entry: CourierCashEntry }) {
  const when = `${shortDate(entry.occurredAt)} · ${clockTime(entry.occurredAt)}`;
  const order = entry.orderId && t("courier.delivery.number", { code: entry.orderId.slice(-4).toUpperCase() });
  return (
    <Card style={styles.row}>
      <View style={styles.flex}>
        <Text>{t(`courier.cash.kind.${entry.kind}`)}</Text>
        <Text tone="muted">{order ? `${order} · ${when}` : when}</Text>
      </View>
      <Text variant="label">{entryAmount(entry)}</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: "center" },
  flex: { flex: 1 },
  gap: { gap: spacing.md, paddingBottom: spacing.md },
  row: { flexDirection: "row", alignItems: "center" },
});
