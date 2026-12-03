import { asc, eq } from "drizzle-orm";
import type { DbExecutor } from "../../../../platform/db/index.js";
import type { PersonalDataSource } from "../../../../platform/privacy/index.js";
import type { AccountId } from "../../../../shared-kernel/index.js";
import { accountRoles, accounts, consentEvidence, consents } from "../persistence/identity.schema.js";

/** Sección "account": cuenta, roles y consentimientos con su evidencia (solo de esta cuenta). */
export class IdentityPersonalDataSource implements PersonalDataSource {
  readonly section = "account";

  constructor(private readonly executor: DbExecutor) {}

  async exportFor(accountId: AccountId): Promise<unknown> {
    const db = this.executor.get();
    const [account] = await db
      .select({ id: accounts.id, email: accounts.email, status: accounts.status, createdAt: accounts.createdAt, activatedAt: accounts.activatedAt })
      .from(accounts)
      .where(eq(accounts.id, accountId));
    const roles = await db
      .select({ role: accountRoles.role, status: accountRoles.status, requestedAt: accountRoles.createdAt, decidedAt: accountRoles.decidedAt })
      .from(accountRoles)
      .where(eq(accountRoles.accountId, accountId))
      .orderBy(asc(accountRoles.createdAt));
    const consentRows = await db
      .select({
        purpose: consents.purpose,
        granted: consents.granted,
        legalDocumentId: consents.legalDocumentId,
        source: consents.source,
        occurredAt: consents.occurredAt,
        ip: consentEvidence.ip,
        userAgent: consentEvidence.userAgent,
      })
      .from(consents)
      .leftJoin(consentEvidence, eq(consentEvidence.consentId, consents.id))
      .where(eq(consents.accountId, accountId))
      .orderBy(asc(consents.occurredAt), asc(consents.id));
    return { ...account, roles, consents: consentRows };
  }
}
