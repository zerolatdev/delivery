import type { OrderSummaryDto } from "@delivery/shared";
import { ActivityIndicator, Pressable, RefreshControl, SectionList, StyleSheet, View } from "react-native";
import { formatMoney } from "@/shared/lib/format-money";
import { t } from "@/shared/lib/i18n/t";
import { Button, Card, Notice, spacing, StatusPill, Text } from "@/shared/ui";
import { useMyOrders } from "../api/orders";
import { shortDate, splitOrders, statusTone } from "../model/order-list";

/** «Mis pedidos» (mockup «Cliente-Pedidos»): en curso arriba, anteriores abajo; tocar abre el seguimiento. */
export function MyOrders({ onOpenOrder }: { onOpenOrder: (id: string) => void }) {
  const query = useMyOrders();
  if (query.isPending) return <ActivityIndicator style={styles.center} />;
  if (query.isError) {
    return (
      <View style={styles.gap}>
        <Notice message={t("orders.list.error")} />
        <Button label={t("common.retry")} variant="secondary" onPress={() => void query.refetch()} />
      </View>
    );
  }

  const { active, past } = splitOrders(query.data.pages.flatMap((p) => p.orders));
  const sections = [
    { title: t("orders.list.active"), data: active },
    { title: t("orders.list.past"), data: past },
  ].filter((s) => s.data.length > 0);

  return (
    <SectionList
      sections={sections}
      keyExtractor={(o) => o.id}
      contentContainerStyle={styles.content}
      stickySectionHeadersEnabled={false}
      ListHeaderComponent={<Text variant="title">{t("orders.list.title")}</Text>}
      ListEmptyComponent={<Text tone="muted">{t("orders.list.empty")}</Text>}
      ListFooterComponent={
        query.hasNextPage ? (
          <Button label={t("orders.list.more")} variant="secondary" loading={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} />
        ) : sections.length > 0 ? (
          <Text tone="muted" style={styles.hint}>
            {t("orders.list.hint")}
          </Text>
        ) : undefined
      }
      refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} />}
      renderSectionHeader={({ section }) => (
        <Text variant="label" tone="muted" style={styles.section}>
          {section.title.toUpperCase()}
        </Text>
      )}
      renderItem={({ item }) => <OrderRow order={item} onPress={() => onOpenOrder(item.id)} />}
    />
  );
}

function OrderRow({ order, onPress }: { order: OrderSummaryDto; onPress: () => void }) {
  const summary = t(order.itemCount === 1 ? "orders.list.summaryOne" : "orders.list.summary", {
    date: shortDate(order.createdAt),
    count: order.itemCount,
    total: formatMoney(order.total.cents),
  });
  return (
    <Pressable accessibilityRole="button" onPress={onPress}>
      <Card>
        <Text variant="label">{order.storeName}</Text>
        <Text tone="muted">{summary}</Text>
        <StatusPill label={t(`orders.status.${order.status}`)} tone={statusTone(order.status)} />
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: "center" },
  gap: { gap: spacing.md },
  content: { gap: spacing.sm, paddingBottom: spacing.lg },
  section: { marginTop: spacing.md },
  hint: { textAlign: "center", marginTop: spacing.md },
});
