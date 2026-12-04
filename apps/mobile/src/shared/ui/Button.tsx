import { ActivityIndicator, Pressable, StyleSheet } from "react-native";
import { Text } from "./Text";
import { colors, radius, spacing } from "./tokens";

export interface ButtonProps {
  label: string;
  onPress: () => void;
  /** `success` para confirmar un avance (p. ej. «Marcar listo»). */
  variant?: "primary" | "secondary" | "success";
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
      style={({ pressed }) => [styles.base, styles[variant], pressed && (variant === "secondary" ? styles.pressedSecondary : styles.pressed), inactive && styles.dimmed]}
    >
      {loading ? (
        <ActivityIndicator color={variant === "secondary" ? colors.text : colors.onStatus} />
      ) : (
        <Text variant="label" style={{ color: variant === "secondary" ? colors.text : colors.onStatus }}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { minHeight: 48, borderRadius: radius.sm, paddingHorizontal: spacing.md, alignItems: "center", justifyContent: "center" },
  primary: { backgroundColor: colors.primary },
  success: { backgroundColor: colors.success },
  secondary: { backgroundColor: colors.background, borderWidth: 1, borderColor: colors.textMuted },
  pressed: { opacity: 0.85 },
  pressedSecondary: { backgroundColor: colors.surface },
  dimmed: { opacity: 0.6 },
});
