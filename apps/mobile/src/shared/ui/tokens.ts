// Paleta del mockup (piedra cálida + naranja). Pensada para la calle y el sol: todo texto ≥ 4.5:1 sobre su fondo.
export const colors = {
  background: "#FFFFFF",
  surface: "#F5F5F4", // fondo de pantallas con tarjetas
  text: "#1C1917", // 17.5:1 sobre blanco
  textMuted: "#57534E", // 7.6:1; también borde de campos (≥ 3:1 para controles)
  border: "#E7E5E4", // separadores y tarjetas (decorativo)
  onStatus: "#FFFFFF",
  primary: "#C2410C", // acciones principales y enlaces (5.2:1 con blanco)
  primaryPressed: "#9A3412",
  primarySoft: "#FFF1E8", // fondo de avisos de marca (primary encima: 4.7:1)
  neutral: "#57534E", // estado informativo (p. ej. sin conexión)
  success: "#166534",
  successSoft: "#ECFDF3",
  warning: "#854D0E", // problemas del servicio (6.9:1 con blanco)
  warningSoft: "#FEF9C3",
  danger: "#B91C1C", // errores
  dangerSoft: "#FEF2F2",
} as const;

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;

export const radius = { sm: 8, md: 12, pill: 999 } as const;

export const typography = {
  title: { fontSize: 28, fontWeight: "700", lineHeight: 34 },
  body: { fontSize: 16, fontWeight: "400", lineHeight: 22 },
  label: { fontSize: 14, fontWeight: "600", lineHeight: 20 },
} as const;
