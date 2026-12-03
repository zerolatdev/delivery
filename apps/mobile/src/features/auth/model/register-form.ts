import type { MessageKey } from "@/shared/lib/i18n/es";
import { isValidEmail } from "./login-form";

export interface RegisterForm {
  email: string;
  fullName: string;
  phone: string;
  /** Casilla obligatoria y nunca premarcada: términos y privacidad. */
  acceptLegal: boolean;
  /** Casilla aparte, opcional y no premarcada (LOPDP). */
  marketingOptIn: boolean;
}

export type RegisterField = "email" | "fullName" | "phone" | "acceptLegal";
export type RegisterErrors = Partial<Record<RegisterField, MessageKey>>;

// Misma regla que PhoneEc en el API: 09XXXXXXXX, 5939… o +5939…, con espacios o guiones.
const PHONE_EC = /^(?:\+?593|0)9\d{8}$/;

export function validateRegisterForm(form: RegisterForm): RegisterErrors {
  const errors: RegisterErrors = {};
  if (!isValidEmail(form.email)) errors.email = "auth.error.emailInvalid";
  const name = form.fullName.trim();
  if (name.length < 2 || name.length > 100) errors.fullName = "register.error.fullName";
  if (!PHONE_EC.test(form.phone.replace(/[\s-]/g, ""))) errors.phone = "register.error.phone";
  if (!form.acceptLegal) errors.acceptLegal = "register.error.acceptLegal";
  return errors;
}

/** Error del API → campo con mensaje, o mensaje general. `reloadLegal`: los textos cambiaron. */
export function registerFailure(
  status: number | null,
  code: string | null,
): { field?: RegisterField; message: MessageKey; reloadLegal?: boolean } {
  if (code === "INVALID_PHONE") return { field: "phone", message: "register.error.phone" };
  if (code === "INVALID_FULL_NAME") return { field: "fullName", message: "register.error.fullName" };
  if (code === "INVALID_EMAIL" || code === "EMAIL_REJECTED") return { field: "email", message: "auth.error.emailInvalid" };
  if (code === "LEGAL_DOCUMENT_OUTDATED") return { field: "acceptLegal", message: "register.error.legalOutdated", reloadLegal: true };
  if (status === 429) return { message: "register.error.tooMany" };
  if (status === null) return { message: "auth.error.network" };
  return { message: "register.error.unavailable" };
}
