import { type Brand, type DomainError, domainError, err, ok, type Result } from "../../../shared-kernel/index.js";

export type Email = Brand<string, "Email">;

// Validación de forma; que el buzón exista lo confirma el correo de verificación de Supabase.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Normaliza a minúsculas sin espacios: un correo = una cuenta, sin importar mayúsculas. */
export function parseEmail(raw: string): Result<Email, DomainError<"INVALID_EMAIL">> {
  const email = raw.trim().toLowerCase();
  if (email.length > 254 || !EMAIL.test(email)) return err(domainError("invalid", "INVALID_EMAIL", "Correo inválido"));
  return ok(email as Email);
}
