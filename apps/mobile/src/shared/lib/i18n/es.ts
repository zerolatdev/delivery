// Textos de la app. Las claves son el contrato: `t()` solo acepta claves que existen (lo verifica tsc).
export const es = {
  "app.name": "Delivery Zumba",
  "home.comingSoon": "Muy pronto podrás pedir desde aquí.",
  "common.retry": "Reintentar",
  "welcome.subtitle": "Pide en Zumba y recibe en tu puerta.",
  "merchant.comingSoon": "Muy pronto verás aquí los pedidos de tu local.",
  "courier.comingSoon": "Muy pronto verás aquí tus entregas.",
  "account.pending.title": "Tu cuenta está en revisión",
  "account.pending.body": "Te avisaremos cuando esté aprobada.",
  "account.unavailable.title": "No pudimos cargar tu cuenta",
  "account.unavailable.body": "Revisa tu conexión e inténtalo de nuevo.",
  "connection.offline": "Sin conexión. Revisa tu señal o tu wifi.",
  "connection.unreachable": "No podemos llegar al servidor. Reintentando…",
  "connection.degraded": "El servicio tiene problemas. Algunas funciones pueden fallar.",
} as const;

export type MessageKey = keyof typeof es;
