// Pensado para usar en la calle y al sol: contraste alto (texto sobre fondo ≥ 4.5:1) y tamaños generosos.
export const colors = {
  background: "#FFFFFF",
  text: "#111827",
  textMuted: "#4B5563",
  onStatus: "#FFFFFF",
  primary: "#1D4ED8", // acciones principales (contraste 6.7:1 con texto blanco)
  neutral: "#4B5563", // estado informativo (p. ej. sin conexión)
  warning: "#B45309", // problemas del servicio
  danger: "#B91C1C", // errores de formulario
} as const;

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;

export const typography = {
  title: { fontSize: 28, fontWeight: "700", lineHeight: 34 },
  body: { fontSize: 16, fontWeight: "400", lineHeight: 22 },
  label: { fontSize: 14, fontWeight: "600", lineHeight: 20 },
} as const;
