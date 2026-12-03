import type { AccountId, DomainError, Result } from "../../../../shared-kernel/index.js";
import type { Email } from "../email.js";

export type AuthProviderError =
  /** Formato o dominio de correo que el proveedor no acepta. */
  | DomainError<"EMAIL_REJECTED">
  /** No cumple la política de contraseñas del proveedor. */
  | DomainError<"PASSWORD_REJECTED">
  /** El correo ya pertenece a otro usuario del proveedor. */
  | DomainError<"EMAIL_ALREADY_REGISTERED">
  /** Red, timeout, 5xx o límite de envío: el cliente reintenta. */
  | DomainError<"AUTH_PROVIDER_UNAVAILABLE">;

/** Usuarios en el proveedor de identidad (Supabase Auth). */
export interface AuthProvider {
  /**
   * Crea el usuario con el id de la cuenta y envía el correo de confirmación.
   * Idempotente: si ya existe con ese id y correo, reenvía la confirmación y devuelve ok.
   */
  createUser(input: { id: AccountId; email: Email; password: string }): Promise<Result<void, AuthProviderError>>;
}

export const AUTH_PROVIDER = Symbol("AUTH_PROVIDER");
