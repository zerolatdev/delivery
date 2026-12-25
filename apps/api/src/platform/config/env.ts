import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//),
  SUPABASE_URL: z.url({ protocol: /^https$/ }),
  SUPABASE_SECRET_KEY: z.string().min(1),
  APP_VERSION: z.string().min(1).default("0.1.0"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  // Sin valor: activo salvo con NODE_ENV=test (las pruebas llaman drainOnce a mano).
  OUTBOX_RELAY_ENABLED: z.stringbool().optional(),
  OUTBOX_POLL_INTERVAL_MS: z.coerce.number().int().positive().default(2_000),
  OUTBOX_BATCH_SIZE: z.coerce.number().int().positive().max(500).default(50),
  // 84 intentos con pausas de hasta una hora: unos tres días antes de darlo por fallido.
  OUTBOX_MAX_ATTEMPTS: z.coerce.number().int().positive().default(84),
  // Días que se conservan los eventos publicados (la purga corre cada hora junto al relay).
  OUTBOX_RETENTION_DAYS: z.coerce.number().int().positive().default(30),
  // Minutos que tiene el comercio para aceptar un pedido antes de que se cancele solo (decisión P6).
  ORDER_MERCHANT_RESPONSE_MINUTES: z.coerce.number().int().min(1).max(60).default(5),
  // Revisión de plazos vencidos. Sin valor: activa salvo con NODE_ENV=test (las pruebas llaman runOnce).
  ORDER_DEADLINES_ENABLED: z.stringbool().optional(),
  ORDER_DEADLINES_POLL_MS: z.coerce.number().int().positive().default(30_000),
  // Deuda en efectivo (centavos) desde la que un repartidor no puede aceptar entregas nuevas.
  COURIER_CASH_LIMIT_CENTS: z.coerce.number().int().positive().default(2_000),
  // Avisos push: "console" solo los registra en el log; "expo" los envía por el Expo Push Service (D12).
  PUSH_PROVIDER: z.enum(["console", "expo"]).default("console"),
  // Opcional: token de acceso de Expo si se activa "Enhanced Security for Push Notifications".
  EXPO_ACCESS_TOKEN: z.string().min(1).optional(),
});

export type Env = z.infer<typeof envSchema>;

export class EnvValidationError extends Error {
  constructor(readonly keys: string[]) {
    // Solo nombres de variables: nunca valores, que pueden ser secretos.
    super(`Variables de entorno inválidas o faltantes: ${keys.join(", ")}`);
    this.name = "EnvValidationError";
  }
}

export function loadEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (result.success) return result.data;

  const invalid = new Set(result.error.issues.map((issue) => String(issue.path[0])));
  const keys = Object.keys(envSchema.shape).filter((key) => invalid.has(key));
  throw new EnvValidationError(keys);
}
