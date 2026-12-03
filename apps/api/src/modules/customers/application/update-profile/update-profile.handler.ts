import { type AccountId, ok, type Result } from "../../../../shared-kernel/index.js";
import { type CustomerProfile, updateProfile, type UpdateProfileError } from "../../domain/customer-profile.js";
import type { CustomerProfileRepository } from "../../domain/ports/customer-profile.repository.js";

/** accountId siempre del principal: cada cuenta solo cambia su propio perfil. */
export class UpdateProfile {
  constructor(private readonly profiles: CustomerProfileRepository) {}

  async execute(
    accountId: AccountId,
    changes: { fullName?: string; phone?: string },
  ): Promise<Result<CustomerProfile, UpdateProfileError>> {
    const updated = updateProfile(accountId, await this.profiles.findByAccountId(accountId), changes);
    if (!updated.ok) return updated;
    await this.profiles.save(updated.value);
    return ok(updated.value);
  }
}
