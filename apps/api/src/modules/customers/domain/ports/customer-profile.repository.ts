import type { AccountId } from "../../../../shared-kernel/index.js";
import type { CustomerProfile } from "../customer-profile.js";

export interface CustomerProfileRepository {
  /** Inserta el perfil si la cuenta aún no tiene uno; si ya tiene, no lo toca. */
  insertIfAbsent(profile: CustomerProfile): Promise<void>;
  findByAccountId(accountId: AccountId): Promise<CustomerProfile | null>;
  /** Crea o reemplaza el perfil de la cuenta. */
  save(profile: CustomerProfile): Promise<void>;
}

export const CUSTOMER_PROFILE_REPOSITORY = Symbol("CUSTOMER_PROFILE_REPOSITORY");
