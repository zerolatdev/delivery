import type { ConsentSource } from "@delivery/shared";
import type { AccountId, DomainError } from "../../../../shared-kernel/index.js";
import type { ConsentEvidence } from "../../domain/ports/consent.repository.js";
import type { AuthProviderError } from "../../domain/ports/auth-provider.js";

export interface RegisterAccountCommand {
  readonly email: string;
  readonly password: string;
  /** El rol con el que se registra; admin no se registra. */
  readonly role: "customer" | "merchant" | "courier";
  /** Ids de los documentos legales que la persona vio y aceptó. */
  readonly acceptedDocumentIds: readonly string[];
  readonly marketingOptIn: boolean;
  readonly source: ConsentSource;
  readonly evidence: ConsentEvidence;
}

export type RegisterAccountOutcome =
  /** Cuenta nueva, o un reintento que completó un registro pendiente. */
  | { readonly status: "registered"; readonly accountId: AccountId }
  /**
   * El correo ya tiene una cuenta activa. El llamador responde igual que a un registro nuevo
   * (no revela que el correo existe) y no toca esa cuenta.
   */
  | { readonly status: "already_registered" };

export type RegisterAccountError =
  | DomainError<"INVALID_EMAIL">
  | DomainError<"LEGAL_DOCUMENT_OUTDATED">
  | DomainError<"ACCOUNT_DELETED">
  | DomainError<"ROLE_NOT_GRANTABLE">
  | DomainError<"ROLE_NOT_FOUND">
  | DomainError<"ROLE_NOT_PENDING">
  | AuthProviderError;
