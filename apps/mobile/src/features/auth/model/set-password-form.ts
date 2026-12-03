import type { MessageKey } from "@/shared/lib/i18n/es";
import type { SetPasswordResult } from "@/shared/lib/session/auth-session";

export interface SetPasswordForm {
  password: string;
  confirmation: string;
}

export type SetPasswordErrors = Partial<Record<keyof SetPasswordForm, MessageKey>>;

/** 8-72: mínimo propio; 72 es el límite de bcrypt en Supabase. La política fina la aplica Supabase. */
export function validateSetPasswordForm(form: SetPasswordForm): SetPasswordErrors {
  const errors: SetPasswordErrors = {};
  if (form.password.length < 8 || form.password.length > 72) errors.password = "auth.error.passwordLength";
  else if (form.password !== form.confirmation) errors.confirmation = "auth.error.passwordMismatch";
  return errors;
}

export function setPasswordErrorKey(result: SetPasswordResult): MessageKey | null {
  if (result === "ok") return null;
  return result === "weak_password" ? "auth.error.weakPassword" : "auth.error.network";
}
