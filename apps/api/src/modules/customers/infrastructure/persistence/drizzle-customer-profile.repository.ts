import type { DbExecutor } from "../../../../platform/db/index.js";
import type { CustomerProfile } from "../../domain/customer-profile.js";
import type { CustomerProfileRepository } from "../../domain/ports/customer-profile.repository.js";
import { customerProfiles } from "./customers.schema.js";

export class DrizzleCustomerProfileRepository implements CustomerProfileRepository {
  constructor(private readonly executor: DbExecutor) {}

  async insertIfAbsent(profile: CustomerProfile): Promise<void> {
    await this.executor.get().insert(customerProfiles).values(profile).onConflictDoNothing({ target: customerProfiles.accountId });
  }
}
