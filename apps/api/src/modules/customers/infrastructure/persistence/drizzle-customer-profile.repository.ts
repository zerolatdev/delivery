import { eq, sql } from "drizzle-orm";
import type { DbExecutor } from "../../../../platform/db/index.js";
import type { AccountId } from "../../../../shared-kernel/index.js";
import type { CustomerProfile } from "../../domain/customer-profile.js";
import type { PhoneEc } from "../../domain/phone-ec.js";
import type { CustomerProfileRepository } from "../../domain/ports/customer-profile.repository.js";
import { customerProfiles } from "./customers.schema.js";

export class DrizzleCustomerProfileRepository implements CustomerProfileRepository {
  constructor(private readonly executor: DbExecutor) {}

  async insertIfAbsent(profile: CustomerProfile): Promise<void> {
    await this.executor.get().insert(customerProfiles).values(profile).onConflictDoNothing({ target: customerProfiles.accountId });
  }

  async findByAccountId(accountId: AccountId): Promise<CustomerProfile | null> {
    const [row] = await this.executor.get().select().from(customerProfiles).where(eq(customerProfiles.accountId, accountId));
    if (!row) return null;
    return { accountId, fullName: row.fullName, phone: row.phone as PhoneEc, phoneVerifiedAt: row.phoneVerifiedAt };
  }

  async save(profile: CustomerProfile): Promise<void> {
    const { accountId: _, ...changes } = profile;
    await this.executor
      .get()
      .insert(customerProfiles)
      .values(profile)
      .onConflictDoUpdate({ target: customerProfiles.accountId, set: { ...changes, updatedAt: sql`now()` } });
  }
}
