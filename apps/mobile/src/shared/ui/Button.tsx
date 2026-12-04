import { ActivityIndicator, Pressable, StyleSheet } from "react-native";
import { Text } from "./Text";
import { colors, radius, spacing } from "./tokens";

export interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary";
  /** Muestra un indicador y bloquea toques repetidos. */
  loading?: boolean;
  disabled?: boolean;
}

/** Botón de 48 dp de alto mínimo: fácil de tocar en la calle. */
export function Button({ label, onPress, variant = "primary", loading = false, disabled = false }: ButtonProps) {
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [styles.base, styles[variant], pressed && (variant === "primary" ? styles.pressed : styles.pressedSecondary), inactive && styles.dimmed]}
    >
      {loading ? (
        <ActivityIndicator color={variant === "primary" ? colors.onStatus : colors.text} />
      ) : (
        <Text variant="label" style={{ color: variant === "primary" ? colors.onStatus : colors.text }}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { minHeight: 48, borderRadius: radius.sm, paddingHorizontal: spacing.md, alignItems: "center", justifyContent: "center" },
  primary: { backgroundColor: colors.primary },
  secondary: { backgroundColor: colors.background, borderWidth: 1, borderColor: colors.textMuted },
  pressed: { backgroundColor: colors.primaryPressed },
  pressedSecondary: { backgroundColor: colors.surface },
  dimmed: { opacity: 0.6 },
});
