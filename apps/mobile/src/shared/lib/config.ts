import { z } from "zod";

const DEV_API_PORT = 3000;

/**
 * URL base del API. En desarrollo, si no se define EXPO_PUBLIC_API_URL, usa la IP
 * del Metro que sirvió el bundle: así el teléfono en la misma wifi llega al API local.
 */
export function resolveApiUrl(input: { apiUrl: string | undefined; devHostUri: string | undefined }): string {
  const fallback = input.devHostUri ? `http://${input.devHostUri.split(":")[0]}:${DEV_API_PORT}` : undefined;
  // `||`, no `??`: una variable vacía en .env llega como "" y también debe usar el fallback.
  const parsed = z.url().safeParse(input.apiUrl?.trim() || fallback);
  if (!parsed.success) {
    throw new Error("EXPO_PUBLIC_API_URL falta o no es una URL válida (p. ej. http://192.168.1.10:3000)");
  }
  return parsed.data.replace(/\/+$/, "");
}

export interface SupabaseConfig {
  url: string;
  /** Clave publicable (antes "anon"): segura en la app; los permisos los aplica el API. */
  publishableKey: string;
}

/** Supabase solo para Auth (login, refresco, contraseña). El registro va por el API. */
export function resolveSupabaseConfig(input: { url: string | undefined; publishableKey: string | undefined }): SupabaseConfig {
  const parsed = z
    .object({ url: z.url({ protocol: /^https$/ }), publishableKey: z.string().min(1) })
    .safeParse(input);
  if (!parsed.success) {
    throw new Error("EXPO_PUBLIC_SUPABASE_URL (https) o EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY faltan o son inválidas");
  }
  return { url: parsed.data.url.replace(/\/+$/, ""), publishableKey: parsed.data.publishableKey };
}
