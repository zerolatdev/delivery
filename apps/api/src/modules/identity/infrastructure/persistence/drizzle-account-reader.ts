import { asc, eq } from "drizzle-orm";
import type { Db } from "../../../../platform/db/index.js";
import type { AccountId } from "../../../../shared-kernel/index.js";
import type { AccountView } from "../../domain/account-access.js";
import type { AccountReader } from "../../domain/ports/account-reader.js";
import { accountRoles, accounts } from "./identity.schema.js";

export class DrizzleAccountReader implements AccountReader {
  constructor(private readonly db: Db) {}

  async findById(id: AccountId): Promise<AccountView | null> {
    const [account] = await this.db
      .select({ email: accounts.email, status: accounts.status })
      .from(accounts)
      .where(eq(accounts.id, id));
    if (!account) return null;

    const roles = await this.db
      .select({ role: accountRoles.role, status: accountRoles.status })
      .from(accountRoles)
      .where(eq(accountRoles.accountId, id))
      .orderBy(asc(accountRoles.role));
    return { id, ...account, roles };
  }
}
