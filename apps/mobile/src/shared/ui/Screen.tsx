import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { colors, spacing } from "./tokens";

/** Contenedor de pantalla. `centered` para un solo mensaje; `surface` para pantallas de tarjetas (fondo gris claro). */
export function Screen({ children, centered = false, surface = false }: { children: ReactNode; centered?: boolean; surface?: boolean }) {
  return <View style={[styles.screen, surface && styles.surface, centered && styles.centered]}>{children}</View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: spacing.lg, backgroundColor: colors.background },
  surface: { backgroundColor: colors.surface },
  centered: { alignItems: "center", justifyContent: "center" },
});
