import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { colors, spacing } from "./tokens";

/** Contenedor de pantalla. `centered` para pantallas de un solo mensaje. */
export function Screen({ children, centered = false }: { children: ReactNode; centered?: boolean }) {
  return <View style={[styles.screen, centered && styles.centered]}>{children}</View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: spacing.lg, backgroundColor: colors.background },
  centered: { alignItems: "center", justifyContent: "center" },
});
