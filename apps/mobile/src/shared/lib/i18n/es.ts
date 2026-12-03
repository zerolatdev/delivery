// Textos de la app. Las claves son el contrato: `t()` solo acepta claves que existen (lo verifica tsc).
export const es = {
  "app.name": "Delivery Zumba",
  "home.comingSoon": "Muy pronto podrás pedir desde aquí.",
  "connection.offline": "Sin conexión. Revisa tu señal o tu wifi.",
  "connection.unreachable": "No podemos llegar al servidor. Reintentando…",
  "connection.degraded": "El servicio tiene problemas. Algunas funciones pueden fallar.",
} as const;

export type MessageKey = keyof typeof es;
