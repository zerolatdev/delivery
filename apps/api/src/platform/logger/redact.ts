// Campos que nunca llegan a los logs (credenciales y datos personales, LOPDP).
// pino solo admite comodines de un nivel: se listan la raíz y un nivel de anidación.
const SENSITIVE_KEYS = ["email", "phone", "password", "full_name", "location"];

export const REDACT_PATHS = [
  "req.headers.authorization",
  "req.headers.cookie",
  "headers.authorization",
  "headers.cookie",
  ...SENSITIVE_KEYS,
  ...SENSITIVE_KEYS.map((key) => `*.${key}`),
];
