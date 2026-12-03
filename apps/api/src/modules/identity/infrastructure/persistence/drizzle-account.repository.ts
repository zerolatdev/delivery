import { asc, eq, type SQL, sql } from "drizzle-orm";
import type { DbExecutor } from "../../../../platform/db/index.js";
import type { AccountId } from "../../../../shared-kernel/index.js";
import { Account } from "../../domain/account.js";
import type { Email } from "../../domain/email.js";
import type { AccountRepository } from "../../domain/ports/account.repository.js";
import { accountRoles, accounts } from "./identity.schema.js";

export class DrizzleAccountRepository implements AccountRepository {
  constructor(private readonly executor: DbExecutor) {}

  async findByEmail(email: Email): Promise<Account | null> {
    return this.findOne(eq(accounts.email, email));
  }

  async findById(id: AccountId): Promise<Account | null> {
    return this.findOne(eq(accounts.id, id));
  }

  private async findOne(where: SQL): Promise<Account | null> {
    const db = this.executor.get();
    const [row] = await db.select().from(accounts).where(where);
    if (!row) return null;
    const roles = await db.select().from(accountRoles).where(eq(accountRoles.accountId, row.id)).orderBy(asc(accountRoles.createdAt));
    return Account.restore({
      id: row.id as AccountId,
      email: row.email as Email | null,
      status: row.status,
      activatedAt: row.activatedAt,
      deletedAt: row.deletedAt,
      roles: roles.map((r) => ({ role: r.role, status: r.status, decidedAt: r.decidedAt, decidedBy: r.decidedBy as AccountId | null })),
    });
  }

  async insertPending(account: Account): Promise<{ created: boolean }> {
    const { id, email, status } = account.toSnapshot();
    const inserted = await this.executor
      .get()
      .insert(accounts)
      .values({ id, email, status })
      .onConflictDoNothing({ target: accounts.email })
      .returning({ id: accounts.id });
    return { created: inserted.length > 0 };
  }

  async save(account: Account): Promise<void> {
    const db = this.executor.requireTx(); // cuenta y roles juntos
    const { id, email, status, activatedAt, deletedAt, roles } = account.toSnapshot();
    await db.update(accounts).set({ email, status, activatedAt, deletedAt }).where(eq(accounts.id, id));
    if (roles.length === 0) return;
    await db
      .insert(accountRoles)
      .values(roles.map((r) => ({ accountId: id, ...r })))
      .onConflictDoUpdate({
        target: [accountRoles.accountId, accountRoles.role],
        set: { status: sql`excluded.status`, decidedAt: sql`excluded.decided_at`, decidedBy: sql`excluded.decided_by` },
      });
  }
}
