import { asc, eq } from "drizzle-orm";
import type { Db } from "../../../../platform/db/index.js";
import type { AccountId } from "../../../../shared-kernel/index.js";
import type { AccountView } from "../../domain/account-access.js";
import type { AccountReader } from "../../domain/ports/account-reader.js";
import { accountRoles, accounts } from "./identity.schema.js";

export class DrizzleAccountReader implements AccountReader {
  constructor(private readonly db: Db) {}

  async findById(id: AccountId): Promise<AccountView | null> {
    // Una sola consulta: corre en cada petición autenticada.
    const rows = await this.db
      .select({ email: accounts.email, status: accounts.status, role: accountRoles.role, roleStatus: accountRoles.status })
      .from(accounts)
      .leftJoin(accountRoles, eq(accountRoles.accountId, accounts.id))
      .where(eq(accounts.id, id))
      .orderBy(asc(accountRoles.role));
    const [account] = rows;
    if (!account) return null;
    const roles = rows.flatMap((r) => (r.role && r.roleStatus ? [{ role: r.role, status: r.roleStatus }] : []));
    return { id, email: account.email, status: account.status, roles };
  }
}
