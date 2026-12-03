import { type AccountId, type DomainError, domainError, err, ok, type Result } from "../../../shared-kernel/index.js";
import { type PhoneEc, parsePhoneEc } from "./phone-ec.js";

export interface CustomerProfile {
  readonly accountId: AccountId;
  readonly fullName: string;
  readonly phone: PhoneEc;
}

export type CustomerProfileError = DomainError<"INVALID_FULL_NAME"> | DomainError<"INVALID_PHONE">;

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
}): Result<Omit<CustomerProfile, "accountId">, CustomerProfileError> {
  const fullName = parseFullName(input.fullName);
  if (!fullName.ok) return fullName;
  const phone = parsePhoneEc(input.phone);
  if (!phone.ok) return phone;
  return ok({ fullName: fullName.value, phone: phone.value });
}
