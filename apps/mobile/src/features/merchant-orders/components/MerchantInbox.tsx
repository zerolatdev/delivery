import type { OrderStatus, OrderSummaryDto } from "@delivery/shared";
import { useState } from "react";
import { ActivityIndicator, FlatList, StyleSheet, View } from "react-native";
import { formatMoney } from "@/features/catalog";
import type { MessageKey } from "@/shared/lib/i18n/es";
import { t } from "@/shared/lib/i18n/t";
import { Button, Card, Chip, Notice, spacing, Text } from "@/shared/ui";
import { useMerchantOrders } from "../api/merchant-orders";
import { NewOrderCard } from "./NewOrderCard";

const TABS: readonly { status: OrderStatus; label: MessageKey; empty: MessageKey }[] = [
  { status: "PLACED", label: "merchant.orders.tab.new", empty: "merchant.orders.empty.new" },
  { status: "ACCEPTED", label: "merchant.orders.tab.preparing", empty: "merchant.orders.empty.preparing" },
  { status: "READY_FOR_PICKUP", label: "merchant.orders.tab.ready", empty: "merchant.orders.empty.ready" },
];

/** Bandeja del comercio (mockup «Comercio-Bandeja»): Nuevos / Preparando / Listos con su conteo. */
export function MerchantInbox({ footer }: { footer?: React.ReactElement }) {
  const [tab, setTab] = useState<OrderStatus>("PLACED");
  const lists = { PLACED: useMerchantOrders("PLACED"), ACCEPTED: useMerchantOrders("ACCEPTED"), READY_FOR_PICKUP: useMerchantOrders("READY_FOR_PICKUP") };
  const current = lists[tab as keyof typeof lists];
  const active = TABS.find((x) => x.status === tab) ?? TABS[0]!;

  return (
    <View style={styles.flex}>
      <Text variant="title">{t("merchant.orders.title")}</Text>
      <View accessibilityRole="tablist" style={styles.tabs}>
        {TABS.map((x) => (
          <Chip
            key={x.status}
            label={`${t(x.label)} ${lists[x.status as keyof typeof lists].data?.orders.length ?? ""}`.trim()}
            selected={tab === x.status}
            onPress={() => setTab(x.status)}
          />
        ))}
      </View>
      {current.isPending ? (
        <ActivityIndicator style={styles.flex} />
      ) : current.isError ? (
        <View style={styles.gap}>
          <Notice message={t("merchant.orders.error.load")} />
          <Button label={t("common.retry")} variant="secondary" onPress={() => void current.refetch()} />
        </View>
      ) : (
        <FlatList
          data={current.data.orders}
          keyExtractor={(o) => o.id}
          contentContainerStyle={styles.list}
          ListEmptyComponent={<Text tone="muted">{t(active.empty)}</Text>}
          ListFooterComponent={footer}
          renderItem={({ item }) => (tab === "PLACED" ? <NewOrderCard orderId={item.id} /> : <SummaryCard order={item} />)}
        />
      )}
    </View>
  );
}

function SummaryCard({ order }: { order: OrderSummaryDto }) {
  return (
    <Card>
      <Text variant="label">{`#${order.id.slice(-4).toUpperCase()}`}</Text>
      <Text tone="muted">{t("merchant.orders.summary", { count: order.itemCount, total: formatMoney(order.total.cents) })}</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap: { gap: spacing.md },
  tabs: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginVertical: spacing.md },
  list: { gap: spacing.md, paddingBottom: spacing.lg },
});
