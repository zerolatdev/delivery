import { StyleSheet, View } from "react-native";
import { formatMoney } from "@/features/catalog";
import { t } from "@/shared/lib/i18n/t";
import { colors, spacing, Text } from "@/shared/ui";
import { cartSummary } from "../model/cart";
import { useCartStore } from "../model/cart-store";

/** Resumen fijo al pie del menú: cuántos productos lleva y el subtotal estimado (sin envío). */
export function CartBar() {
  const cart = useCartStore((s) => s.cart);
  const { itemCount, subtotalCents } = cartSummary(cart);
  if (itemCount === 0) return null;
  return (
    <View style={styles.bar} accessibilityLiveRegion="polite">
      <Text style={styles.text}>{t("cart.bar", { count: itemCount, store: cart.store?.name ?? "" })}</Text>
      <Text variant="label" style={styles.text}>
        {formatMoney(subtotalCents)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", justifyContent: "space-between", padding: spacing.md, borderRadius: 12, backgroundColor: colors.primary },
  text: { color: colors.background }, // blanco sobre primario (6.7:1)
});
