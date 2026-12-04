import type { MenuProductDto } from "@delivery/shared";
import { useState } from "react";
import { Alert, Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { formatMoney, optionRule } from "@/features/catalog";
import { t } from "@/shared/lib/i18n/t";
import { Button, colors, spacing, Text, TextField } from "@/shared/ui";
import { MAX_QUANTITY, type NewLine, selectionComplete, toggleOption } from "../model/cart";
import { useCartStore } from "../model/cart-store";

export interface AddToCartSheetProps {
  store: { id: string; name: string };
  /** `null` = hoja cerrada. */
  product: MenuProductDto | null;
  onClose: () => void;
}

/** Elegir opciones, cantidad y nota de un producto y agregarlo al carrito. */
export function AddToCartSheet({ store, product, onClose }: AddToCartSheetProps) {
  return (
    <Modal visible={product !== null} animationType="slide" transparent onRequestClose={onClose}>
      {product && <SheetBody key={product.id} store={store} product={product} onClose={onClose} />}
    </Modal>
  );
}

function SheetBody({ store, product, onClose }: { store: AddToCartSheetProps["store"]; product: MenuProductDto; onClose: () => void }) {
  const add = useCartStore((s) => s.add);
  const replaceWith = useCartStore((s) => s.replaceWith);
  const [selected, setSelected] = useState<Record<string, string[]>>({});
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState("");

  const options = product.optionGroups.flatMap((g) => g.options.filter((o) => selected[g.id]?.includes(o.id)));
  const unitCents = product.price.cents + options.reduce((s, o) => s + o.priceDelta.cents, 0);
  const line: NewLine = {
    productId: product.id,
    name: product.name,
    unitPriceCents: product.price.cents,
    options: options.map((o) => ({ optionId: o.id, name: o.name, priceDeltaCents: o.priceDelta.cents })),
    quantity,
    note: note.trim() || null,
  };

  function submit() {
    const result = add(store, line);
    if ("cart" in result) return onClose();
    Alert.alert(t("cart.otherStore.title"), t("cart.otherStore.body", { store: result.currentStore }), [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("cart.otherStore.replace"), style: "destructive", onPress: () => (replaceWith(store, line), onClose()) },
    ]);
  }

  return (
    <View style={styles.backdrop}>
      <View style={styles.sheet}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text variant="title">{product.name}</Text>
          {product.description && <Text tone="muted">{product.description}</Text>}
          {product.optionGroups.map((group) => {
            const rule = optionRule(group);
            return (
              <View key={group.id} style={styles.group}>
                <Text variant="label">{`${group.name} · ${t(rule.key, rule.params)}`}</Text>
                {group.options.map((option) => {
                  const checked = selected[group.id]?.includes(option.id) ?? false;
                  return (
                    <Pressable
                      key={option.id}
                      accessibilityRole={group.maxSelect === 1 ? "radio" : "checkbox"}
                      accessibilityState={{ checked, disabled: !option.available }}
                      disabled={!option.available}
                      onPress={() => setSelected((s) => ({ ...s, [group.id]: toggleOption(s[group.id] ?? [], option.id, group.maxSelect) }))}
                      style={[styles.option, checked && styles.optionChecked, !option.available && styles.disabled]}
                    >
                      <Text style={{ flex: 1 }}>{option.available ? option.name : `${option.name} · ${t("catalog.product.soldOut")}`}</Text>
                      {option.priceDelta.cents > 0 && <Text tone="muted">{`+${formatMoney(option.priceDelta.cents)}`}</Text>}
                    </Pressable>
                  );
                })}
              </View>
            );
          })}
          <TextField label={t("cart.note.label")} placeholder={t("cart.note.placeholder")} value={note} onChangeText={setNote} maxLength={140} />
          <View style={styles.stepper}>
            <Button label="−" variant="secondary" disabled={quantity <= 1} onPress={() => setQuantity((q) => q - 1)} />
            <Text variant="label" accessibilityLabel={t("cart.quantity", { count: quantity })}>
              {String(quantity)}
            </Text>
            <Button label="+" variant="secondary" disabled={quantity >= MAX_QUANTITY} onPress={() => setQuantity((q) => q + 1)} />
          </View>
        </ScrollView>
        <View style={styles.actions}>
          <Button label={t("common.cancel")} variant="secondary" onPress={onClose} />
          <Button
            label={t("cart.add", { total: formatMoney(unitCents * quantity) })}
            disabled={!product.available || !selectionComplete(product.optionGroups, selected)}
            onPress={submit}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.4)" },
  sheet: { maxHeight: "85%", backgroundColor: colors.background, borderTopLeftRadius: 16, borderTopRightRadius: 16 },
  content: { padding: spacing.lg, gap: spacing.md },
  group: { gap: spacing.xs },
  option: { flexDirection: "row", gap: spacing.sm, padding: spacing.md, borderRadius: 8, borderWidth: 1, borderColor: colors.textMuted },
  optionChecked: { borderColor: colors.primary, borderWidth: 2 },
  disabled: { opacity: 0.5 },
  stepper: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.lg },
  actions: { flexDirection: "row", gap: spacing.sm, padding: spacing.lg, justifyContent: "flex-end" },
});
