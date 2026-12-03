import type { Role } from "@delivery/shared";
import type { AccountId, DomainError, Result } from "../../shared-kernel/index.js";

/** Quién hace la request: la cuenta y sus roles aprobados. */
export interface Principal {
  readonly accountId: AccountId;
  readonly roles: ReadonlySet<Role>;
}

/**
 * Traduce un bearer token a un Principal. `ok(null)` = token o cuenta no válidos (401);
 * `err` = no se pudo decidir (p. ej. proveedor caído, 503). Lo implementa identity.
 */
export interface PrincipalResolver {
  resolve(token: string): Promise<Result<Principal | null, DomainError>>;
}

export const PRINCIPAL_RESOLVER = Symbol("PRINCIPAL_RESOLVER");
