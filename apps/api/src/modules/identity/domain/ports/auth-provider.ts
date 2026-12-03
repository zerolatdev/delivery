import type { AccountId, DomainError, Result } from "../../../../shared-kernel/index.js";
import type { Email } from "../email.js";

export type AuthProviderError =
  /** Formato o dominio de correo que el proveedor no acepta. */
  | DomainError<"EMAIL_REJECTED">
  /** El correo ya pertenece a otro usuario del proveedor. */
  | DomainError<"EMAIL_ALREADY_REGISTERED">
  /** Red, timeout, 5xx o límite de envío: el cliente reintenta. */
  | DomainError<"AUTH_PROVIDER_UNAVAILABLE">;

/** Usuarios en el proveedor de identidad (Supabase Auth). */
export interface AuthProvider {
  /**
   * Crea el usuario **sin contraseña** con el id de la cuenta y envía el correo de confirmación.
   * La contraseña la fija la persona después de abrir el enlace (prueba de que el correo es suyo).
   * Idempotente: si ya existe con ese id y correo, reenvía la confirmación y devuelve ok.
   */
  createUser(input: { id: AccountId; email: Email }): Promise<Result<void, AuthProviderError>>;
  /** Borra el usuario del proveedor. Idempotente: si ya no existe, devuelve ok. */
  deleteUser(id: AccountId): Promise<Result<void, DomainError<"AUTH_PROVIDER_UNAVAILABLE">>>;
}

export const AUTH_PROVIDER = Symbol("AUTH_PROVIDER");
