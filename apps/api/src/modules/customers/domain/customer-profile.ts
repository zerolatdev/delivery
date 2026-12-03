import { type AccountId, type DomainError, domainError, err, ok, type Result } from "../../../shared-kernel/index.js";
import { type PhoneEc, parsePhoneEc } from "./phone-ec.js";

export interface CustomerProfile {
  readonly accountId: AccountId;
  readonly fullName: string;
  readonly phone: PhoneEc;
  /** null: el celular no está verificado y no se usa para notificaciones. */
  readonly phoneVerifiedAt: Date | null;
}

export type CustomerProfileError = DomainError<"INVALID_FULL_NAME"> | DomainError<"INVALID_PHONE">;
export type UpdateProfileError = CustomerProfileError | DomainError<"PROFILE_INCOMPLETE">;

/** Nombre sin espacios repetidos, 2-100 caracteres. */
export function parseFullName(raw: string): Result<string, DomainError<"INVALID_FULL_NAME">> {
  const name = raw.trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 100) return err(domainError("invalid", "INVALID_FULL_NAME", "Nombre inválido"));
  return ok(name);
}

/** Datos del perfil validados, antes de saber a qué cuenta pertenecen. */
export function validateProfileData(input: {
  fullName: string;
  phone: string;
}): Result<Pick<CustomerProfile, "fullName" | "phone">, CustomerProfileError> {
  const fullName = parseFullName(input.fullName);
  if (!fullName.ok) return fullName;
  const phone = parsePhoneEc(input.phone);
  if (!phone.ok) return phone;
  return ok({ fullName: fullName.value, phone: phone.value });
}

/**
 * Aplica cambios parciales. Sin perfil previo (registro que no lo completó) se necesitan ambos campos.
 * Cambiar el celular lo deja sin verificar.
 */
export function updateProfile(
  accountId: AccountId,
  current: CustomerProfile | null,
  changes: { fullName?: string; phone?: string },
): Result<CustomerProfile, UpdateProfileError> {
  const fullName = changes.fullName ?? current?.fullName;
  const phone = changes.phone ?? current?.phone;
  if (fullName === undefined || phone === undefined) {
    return err(domainError("rule_violation", "PROFILE_INCOMPLETE", "Faltan nombre o celular"));
  }
  const data = validateProfileData({ fullName, phone });
  if (!data.ok) return data;
  const phoneVerifiedAt = current && current.phone === data.value.phone ? current.phoneVerifiedAt : null;
  return ok({ accountId, ...data.value, phoneVerifiedAt });
}
