import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "./Text";
import { colors, spacing } from "./tokens";

export interface BannerProps {
  message: string;
  tone: "neutral" | "warning";
}

/** Aviso de ancho completo arriba de la pantalla; los lectores de pantalla lo anuncian. */
export function Banner({ message, tone }: BannerProps) {
  const insets = useSafeAreaInsets();
  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[styles.banner, { backgroundColor: colors[tone], paddingTop: insets.top + spacing.sm }]}
    >
      <Text variant="label" tone="onStatus" style={styles.text}>
        {message}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { paddingHorizontal: spacing.md, paddingBottom: spacing.sm },
  text: { textAlign: "center" },
});
