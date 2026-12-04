import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import type { StatusTone } from "./StatusPill";
import { Text } from "./Text";
import { colors, radius, spacing } from "./tokens";

const TONES: Record<Exclude<StatusTone, "neutral">, { fg: string; bg: string }> = {
  brand: { fg: colors.primaryPressed, bg: colors.primarySoft },
  success: { fg: colors.success, bg: colors.successSoft },
  warning: { fg: colors.warning, bg: colors.warningSoft },
  danger: { fg: colors.danger, bg: colors.dangerSoft },
};

/** Aviso en línea con fondo suave; `action` opcional a la derecha (p. ej. «Quitar»). Se anuncia al lector de pantalla. */
export function Notice({ message, tone = "danger", action }: { message: string; tone?: keyof typeof TONES; action?: ReactNode }) {
  const { fg, bg } = TONES[tone];
  return (
    <View accessibilityLiveRegion="polite" style={[styles.notice, { backgroundColor: bg }]}>
      <Text style={[styles.text, { color: fg }]}>{message}</Text>
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  notice: { flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.sm, borderRadius: radius.sm },
  text: { flex: 1 },
});
