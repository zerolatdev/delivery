/**
 * Lo que trae el enlace de un correo de Supabase al volver a la app. Nunca tokens de sesión en la URL
 * (otra app con el mismo esquema podría interceptarlos):
 * - `code`: flujo PKCE (recuperar contraseña, iniciado en este teléfono); solo sirve con el verificador
 *   guardado aquí.
 * - `token_hash` + `type`: confirmación del registro, que dispara el servidor. Plantilla del correo en
 *   Supabase: `{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=email`.
 */
export type AuthCallback =
  | { kind: "code"; code: string }
  | { kind: "token_hash"; tokenHash: string; type: OtpType }
  | { kind: "error"; code: string }
  | { kind: "none" };

export type OtpType = "email" | "signup" | "recovery";
const OTP_TYPES: readonly string[] = ["email", "signup", "recovery"];

/** Lee query y fragmento; Supabase usa uno u otro según el caso. */
export function parseAuthCallback(url: string): AuthCallback {
  const params = new URLSearchParams();
  const [beforeHash, hash = ""] = url.split("#", 2);
  const query = beforeHash?.split("?", 2)[1] ?? "";
  for (const part of [query, hash]) new URLSearchParams(part).forEach((value, key) => params.set(key, value));

  const errorCode = params.get("error_code") ?? params.get("error");
  if (errorCode) return { kind: "error", code: errorCode };
  const code = params.get("code");
  if (code) return { kind: "code", code };
  const tokenHash = params.get("token_hash");
  const type = params.get("type");
  if (tokenHash && type && OTP_TYPES.includes(type)) return { kind: "token_hash", tokenHash, type: type as OtpType };
  return { kind: "none" };
}
