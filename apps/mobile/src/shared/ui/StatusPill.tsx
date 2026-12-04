import { StyleSheet, View } from "react-native";
import { Text } from "./Text";
import { colors, radius, spacing } from "./tokens";

export type StatusTone = "brand" | "success" | "warning" | "danger" | "neutral";

const TONES: Record<StatusTone, { fg: string; bg: string }> = {
  brand: { fg: colors.primaryPressed, bg: colors.primarySoft },
  success: { fg: colors.success, bg: colors.successSoft },
  warning: { fg: colors.warning, bg: colors.warningSoft },
  danger: { fg: colors.danger, bg: colors.dangerSoft },
  neutral: { fg: colors.textMuted, bg: colors.surface },
};

/** Etiqueta corta de estado («Entregado», «Cancelado», «Abierto»). */
export function StatusPill({ label, tone }: { label: string; tone: StatusTone }) {
  const { fg, bg } = TONES[tone];
  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      <Text variant="label" style={{ color: fg }}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { alignSelf: "flex-start", paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.pill },
});
