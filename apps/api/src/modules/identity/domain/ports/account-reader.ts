import type { AccountId } from "../../../../shared-kernel/index.js";
import type { AccountView } from "../account-access.js";

export interface AccountReader {
  /** La cuenta con todos sus roles (cualquier estado), o null si no existe. */
  findById(id: AccountId): Promise<AccountView | null>;
}

export const ACCOUNT_READER = Symbol("ACCOUNT_READER");
