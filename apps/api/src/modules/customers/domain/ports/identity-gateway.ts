import type { ConsentSource } from "@delivery/shared";
import type { AccountId, DomainError, Result } from "../../../../shared-kernel/index.js";

export interface RegisterCustomerAccountInput {
  readonly email: string;
  readonly password: string;
  readonly acceptedDocumentIds: readonly string[];
  readonly marketingOptIn: boolean;
  readonly source: ConsentSource;
  readonly evidence: { readonly ip: string | null; readonly userAgent: string | null };
}

/** `already_registered`: el correo ya tiene cuenta activa; no se revela ni se toca. */
export type RegisteredAccount = { readonly status: "registered"; readonly accountId: AccountId } | { readonly status: "already_registered" };

/** Lo que customers necesita de identity (adaptador → IdentityApi). */
export interface IdentityGateway {
  registerCustomerAccount(input: RegisterCustomerAccountInput): Promise<Result<RegisteredAccount, DomainError>>;
}

export const IDENTITY_GATEWAY = Symbol("IDENTITY_GATEWAY");
