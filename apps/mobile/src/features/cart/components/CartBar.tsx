import { Pressable, StyleSheet } from "react-native";
import { formatMoney } from "@/shared/lib/format-money";
import { t } from "@/shared/lib/i18n/t";
import { colors, spacing, Text } from "@/shared/ui";
import { cartSummary } from "../model/cart";
import { useCartStore } from "../model/cart-store";

/** Resumen fijo al pie del menú: cuántos productos lleva y el subtotal estimado (sin envío). */
export function CartBar({ onPress }: { onPress: () => void }) {
  const cart = useCartStore((s) => s.cart);
  const { itemCount, subtotalCents } = cartSummary(cart);
  if (itemCount === 0) return null;
  return (
    <Pressable style={styles.bar} accessibilityRole="button" accessibilityHint={t("cart.bar.hint")} onPress={onPress}>
      <Text variant="label" style={[styles.text, styles.badge]}>
        {String(itemCount)}
      </Text>
      <Text variant="label" style={[styles.text, { flex: 1 }]}>
        {t("cart.bar")}
      </Text>
      <Text variant="label" style={styles.text}>
        {formatMoney(subtotalCents)}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.md, borderRadius: 12, backgroundColor: colors.primary },
  badge: { minWidth: 28, textAlign: "center", borderRadius: 999, paddingHorizontal: spacing.xs, backgroundColor: "rgba(255,255,255,0.2)" },
  text: { color: colors.background }, // blanco sobre primario (6.7:1)
});
