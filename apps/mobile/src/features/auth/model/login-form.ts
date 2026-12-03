import type { MessageKey } from "@/shared/lib/i18n/es";
import type { SignInResult } from "@/shared/lib/session/auth-session";

export interface LoginForm {
  email: string;
  password: string;
}

export type LoginFormErrors = Partial<Record<keyof LoginForm, MessageKey>>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return EMAIL.test(normalizeEmail(email));
}

/** Validación local antes de llamar a Supabase; vacío = se puede enviar. */
export function validateLoginForm(form: LoginForm): LoginFormErrors {
  const errors: LoginFormErrors = {};
  if (!isValidEmail(form.email)) errors.email = "auth.error.emailInvalid";
  if (form.password.length === 0) errors.password = "auth.error.passwordRequired";
  return errors;
}

/** Mensaje para un inicio de sesión fallido; null si salió bien. */
export function signInErrorKey(result: SignInResult): MessageKey | null {
  switch (result) {
    case "ok":
      return null;
    case "invalid_credentials":
      return "auth.error.invalidCredentials";
    case "email_not_confirmed":
      return "auth.error.emailNotConfirmed";
    case "network":
      return "auth.error.network";
  }
}
