import type { AccountId, DomainError, Result } from "../../../../shared-kernel/index.js";

export interface VerifiedAccessToken {
  readonly accountId: AccountId;
}

export type AccessTokenError =
  /** Token mal formado, vencido, de otro emisor o firmado con otra clave. La causa no se expone. */
  | DomainError<"INVALID_ACCESS_TOKEN">
  /** No se pudo obtener la clave pública del proveedor (red, timeout). */
  | DomainError<"AUTH_PROVIDER_UNAVAILABLE">;

/** Verifica un access token del proveedor de identidad y devuelve la cuenta a la que pertenece. */
export interface AccessTokenVerifier {
  verify(token: string): Promise<Result<VerifiedAccessToken, AccessTokenError>>;
}

export const ACCESS_TOKEN_VERIFIER = Symbol("ACCESS_TOKEN_VERIFIER");
