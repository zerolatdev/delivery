import type { AccountId } from "../../../../shared-kernel/index.js";
import type { CustomerProfile } from "../../domain/customer-profile.js";
import type { CustomerProfileRepository } from "../../domain/ports/customer-profile.repository.js";

/** El perfil de la cuenta autenticada; null si el registro no llegó a crearlo. */
export class GetProfile {
  constructor(private readonly profiles: CustomerProfileRepository) {}

  execute(accountId: AccountId): Promise<CustomerProfile | null> {
    return this.profiles.findByAccountId(accountId);
  }
}
