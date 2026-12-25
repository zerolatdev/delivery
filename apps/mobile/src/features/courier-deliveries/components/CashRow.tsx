import { StyleSheet, View } from "react-native";
import { spacing, Text } from "@/shared/ui";

/** «Pagar al local  $10,80»: concepto a la izquierda y monto a la derecha. */
export function CashRow({ label, amount }: { label: string; amount: string }) {
  return (
    <View style={styles.row}>
      <Text tone="muted" style={styles.flex}>
        {label}
      </Text>
      <Text variant="label">{amount}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
});
