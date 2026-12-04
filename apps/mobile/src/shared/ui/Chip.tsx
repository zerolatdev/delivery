import { Pressable, StyleSheet } from "react-native";
import { Text } from "./Text";
import { colors, radius, spacing } from "./tokens";

/** Opción en forma de pastilla dentro de un grupo de una sola elección (p. ej. «Exacto / $20 / Otro»). */
export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={[styles.chip, selected && styles.selected]}
    >
      <Text variant="label" style={{ color: selected ? colors.onStatus : colors.text }}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: { minHeight: 44, justifyContent: "center", paddingHorizontal: spacing.md, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.textMuted },
  selected: { backgroundColor: colors.text, borderColor: colors.text },
});
