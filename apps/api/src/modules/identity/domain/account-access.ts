import type { AccountStatus, Role, RoleStatus } from "@delivery/shared";
import type { AccountId } from "../../../shared-kernel/index.js";

/** Lo que identity sabe de una cuenta para decidir su acceso. */
export interface AccountAccess {
  readonly status: AccountStatus;
  readonly roles: readonly { readonly role: Role; readonly status: RoleStatus }[];
}

export interface AccountView extends AccountAccess {
  readonly id: AccountId;
  readonly email: string | null;
}

/**
 * Roles con los que la cuenta puede operar, o null si no puede autenticarse.
 * Un JWT de Supabase sigue vigente hasta su `exp` aunque la cuenta se elimine: por eso se consulta la base.
 */
export function accessRoles(account: AccountAccess): ReadonlySet<Role> | null {
  if (account.status === "deleted") return null;
  return new Set(account.roles.filter((r) => r.status === "approved").map((r) => r.role));
}
