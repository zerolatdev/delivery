import type { MerchantInboxStatus } from "@delivery/shared";
import { useState } from "react";
import { ActivityIndicator, FlatList, StyleSheet, View } from "react-native";
import type { MessageKey } from "@/shared/lib/i18n/es";
import { t } from "@/shared/lib/i18n/t";
import { Button, Chip, Notice, spacing, Text } from "@/shared/ui";
import { useMerchantInbox } from "../api/merchant-orders";
import { InProgressCard } from "./InProgressCard";
import { NewOrderCard } from "./NewOrderCard";

const TABS: readonly { status: MerchantInboxStatus; label: MessageKey; empty: MessageKey }[] = [
  { status: "PLACED", label: "merchant.orders.tab.new", empty: "merchant.orders.empty.new" },
  { status: "ACCEPTED", label: "merchant.orders.tab.preparing", empty: "merchant.orders.empty.preparing" },
  { status: "READY_FOR_PICKUP", label: "merchant.orders.tab.ready", empty: "merchant.orders.empty.ready" },
];

/** Bandeja del comercio (mockup «Comercio-Bandeja»): Nuevos / Preparando / Listos con su conteo. */
export function MerchantInbox({ footer }: { footer?: React.ReactElement }) {
  const [tab, setTab] = useState<MerchantInboxStatus>("PLACED");
  const inbox = useMerchantInbox();
  const active = TABS.find((x) => x.status === tab) ?? TABS[0]!;

  return (
    <View style={styles.flex}>
      <Text variant="title">{t("merchant.orders.title")}</Text>
      <View accessibilityRole="tablist" style={styles.tabs}>
        {TABS.map((x) => (
          <Chip
            key={x.status}
            label={`${t(x.label)} ${inbox.data?.[x.status].length ?? ""}`.trim()}
            selected={tab === x.status}
            onPress={() => setTab(x.status)}
          />
        ))}
      </View>
      {inbox.isPending ? (
        <ActivityIndicator style={styles.flex} />
      ) : inbox.isError ? (
        <View style={styles.gap}>
          <Notice message={t("merchant.orders.error.load")} />
          <Button label={t("common.retry")} variant="secondary" onPress={() => void inbox.refetch()} />
        </View>
      ) : (
        <FlatList
          data={inbox.data[tab]}
          keyExtractor={(o) => o.id}
          contentContainerStyle={styles.list}
          ListEmptyComponent={<Text tone="muted">{t(active.empty)}</Text>}
          ListFooterComponent={footer}
          renderItem={({ item }) => (tab === "PLACED" ? <NewOrderCard orderId={item.id} /> : <InProgressCard orderId={item.id} />)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap: { gap: spacing.md },
  tabs: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginVertical: spacing.md },
  list: { gap: spacing.md, paddingBottom: spacing.lg },
});
