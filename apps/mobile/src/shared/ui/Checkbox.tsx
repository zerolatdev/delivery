import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "./Text";
import { colors, spacing } from "./tokens";

export interface CheckboxProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  error?: string | null;
}

/** Casilla de 48 dp de alto mínimo. */
export function Checkbox({ label, checked, onChange, error }: CheckboxProps) {
  return (
    <View style={{ marginBottom: spacing.md }}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        accessibilityLabel={label}
        onPress={() => onChange(!checked)}
        style={styles.row}
      >
        <View style={[styles.box, checked && styles.checked, error ? styles.boxError : null]}>
          {checked ? <Text tone="onStatus">✓</Text> : null}
        </View>
        <Text style={styles.label}>{label}</Text>
      </Pressable>
      {error ? (
        <Text variant="label" accessibilityLiveRegion="polite" style={{ color: colors.danger }}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: spacing.sm },
  box: { width: 28, height: 28, borderWidth: 2, borderColor: colors.textMuted, borderRadius: 4, alignItems: "center", justifyContent: "center" },
  checked: { backgroundColor: colors.primary, borderColor: colors.primary },
  boxError: { borderColor: colors.danger },
  label: { flex: 1 },
});
