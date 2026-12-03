import { type Brand, type DomainError, domainError, err, ok, type Result } from "../../../shared-kernel/index.js";

/** Celular de Ecuador en E.164: +5939XXXXXXXX. */
export type PhoneEc = Brand<string, "PhoneEc">;

/** Acepta 09XXXXXXXX, 5939XXXXXXXX o +5939XXXXXXXX, con espacios o guiones. Los fijos no reciben SMS ni WhatsApp. */
export function parsePhoneEc(raw: string): Result<PhoneEc, DomainError<"INVALID_PHONE">> {
  const digits = raw.replace(/[\s-]/g, "");
  const match = /^(?:\+?593|0)(9\d{8})$/.exec(digits);
  if (!match) return err(domainError("invalid", "INVALID_PHONE", "Celular de Ecuador inválido"));
  return ok(`+593${match[1]}` as PhoneEc);
}
