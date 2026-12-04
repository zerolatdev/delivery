import type { MenuProductDto } from "@delivery/shared";
import { ActivityIndicator, Pressable, SectionList, StyleSheet, View } from "react-native";
import { t } from "@/shared/lib/i18n/t";
import { Button, colors, spacing, Text } from "@/shared/ui";
import { useStoreMenu } from "../api/catalog";
import { catalogErrorMessage } from "../model/catalog-error";
import { formatMoney } from "../model/format-money";
import { optionRule } from "../model/option-rule";
import { storeStatus } from "../model/store-status";

function ProductRow({ product }: { product: MenuProductDto }) {
  return (
    <View style={[styles.product, !product.available && styles.soldOut]}>
      <View style={styles.row}>
        <Text variant="label" style={{ flex: 1 }}>
          {product.name}
        </Text>
        <Text variant="label">{formatMoney(product.price.cents)}</Text>
      </View>
      {product.description && <Text tone="muted">{product.description}</Text>}
      {!product.available && <Text style={{ color: colors.danger }}>{t("catalog.product.soldOut")}</Text>}
      {product.optionGroups.map((group) => {
        const rule = optionRule(group);
        const options = group.options
          .filter((o) => o.available)
          .map((o) => (o.priceDelta.cents > 0 ? `${o.name} (+${formatMoney(o.priceDelta.cents)})` : o.name));
        return (
          <Text key={group.id} tone="muted">
            {`${group.name} · ${t(rule.key, rule.params)}: ${options.join(", ")}`}
          </Text>
        );
      })}
    </View>
  );
}

export interface StoreMenuProps {
  storeId: string;
  /** Tocar un producto disponible con el comercio abierto (la ruta abre el carrito). */
  onSelectProduct?: (store: { id: string; name: string }, product: MenuProductDto) => void;
}

/** Menú de un comercio para el cliente. */
export function StoreMenu({ storeId, onSelectProduct }: StoreMenuProps) {
  const menu = useStoreMenu(storeId);

  if (menu.isPending) return <ActivityIndicator style={styles.center} />;
  if (menu.isError) {
    return (
      <View style={styles.center}>
        <Text tone="muted">{t(catalogErrorMessage(menu.error))}</Text>
        <Button label={t("common.retry")} variant="secondary" onPress={() => menu.refetch()} />
      </View>
    );
  }

  const { store, categories } = menu.data;
  const status = storeStatus(store, new Date());
  return (
    <SectionList
      sections={categories.map((c) => ({ key: c.id, title: c.name, data: c.products }))}
      keyExtractor={(p) => p.id}
      stickySectionHeadersEnabled={false}
      onRefresh={() => menu.refetch()}
      refreshing={menu.isRefetching}
      ListHeaderComponent={
        <View style={styles.header}>
          <Text variant="title">{store.name}</Text>
          {store.description && <Text tone="muted">{store.description}</Text>}
          <Text style={{ color: store.isOpen ? colors.primary : colors.textMuted }}>
            {`${t(status.key, status.params)} · ${t("catalog.store.prepTime", { minutes: store.prepTimeMinutes })}`}
          </Text>
        </View>
      }
      ListEmptyComponent={<Text tone="muted">{t("catalog.menu.empty")}</Text>}
      renderSectionHeader={({ section }) => (
        <Text variant="label" style={styles.section}>
          {section.title}
        </Text>
      )}
      renderItem={({ item }) =>
        onSelectProduct && store.isOpen && item.available ? (
          <Pressable accessibilityRole="button" onPress={() => onSelectProduct({ id: store.id, name: store.name }, item)}>
            <ProductRow product={item} />
          </Pressable>
        ) : (
          <ProductRow product={item} />
        )
      }
    />
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: "center", gap: spacing.md },
  header: { gap: spacing.xs, marginBottom: spacing.md },
  section: { marginTop: spacing.lg, marginBottom: spacing.sm, color: colors.textMuted, textTransform: "uppercase" },
  product: { paddingVertical: spacing.sm, gap: spacing.xs, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.textMuted },
  soldOut: { opacity: 0.6 },
  row: { flexDirection: "row", gap: spacing.sm },
});
