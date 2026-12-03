import type { LegalDocumentKind } from "@delivery/shared";
import { asc, eq, inArray, sql } from "drizzle-orm";
import { v7 as uuidv7 } from "uuid";
import type { DbExecutor } from "../../../../platform/db/index.js";
import type { AccountId } from "../../../../shared-kernel/index.js";
import type { ConsentEvent } from "../../domain/consent-ledger.js";
import type { ConsentEvidence, ConsentRepository } from "../../domain/ports/consent.repository.js";
import { consentEvidence, consents } from "./identity.schema.js";

export class DrizzleConsentRepository implements ConsentRepository {
  constructor(private readonly executor: DbExecutor) {}

  async append(accountId: AccountId, events: readonly ConsentEvent[], evidence: ConsentEvidence): Promise<void> {
    if (events.length === 0) return;
    const db = this.executor.requireTx(); // consentimiento y su evidencia juntos
    // UUIDv7: ordenables por creación, desempatan eventos del mismo instante.
    const rows = events.map((e) => ({
      id: uuidv7(),
      accountId,
      purpose: e.purpose,
      granted: e.granted,
      legalDocumentId: e.legalDocument?.id ?? null,
      legalDocumentHash: e.legalDocument?.contentHash ?? null,
      source: e.source,
      occurredAt: e.occurredAt,
    }));
    await db.insert(consents).values(rows);
    if (evidence.ip !== null || evidence.userAgent !== null) {
      await db.insert(consentEvidence).values(rows.map((r) => ({ consentId: r.id, ...evidence })));
    }
  }

  async lock(accountId: AccountId): Promise<void> {
    await this.executor.requireTx().execute(sql`select 1 from identity.accounts where id = ${accountId} for update`);
  }

  async eraseEvidenceOf(accountId: AccountId): Promise<void> {
    const ofAccount = this.executor.get().select({ id: consents.id }).from(consents).where(eq(consents.accountId, accountId));
    await this.executor.requireTx().delete(consentEvidence).where(inArray(consentEvidence.consentId, ofAccount));
  }

  async historyOf(accountId: AccountId): Promise<ConsentEvent[]> {
    const rows = await this.executor
      .get()
      .select()
      .from(consents)
      .where(eq(consents.accountId, accountId))
      .orderBy(asc(consents.occurredAt), asc(consents.id));
    return rows.map((r) => ({
      purpose: r.purpose,
      granted: r.granted,
      legalDocument:
        r.legalDocumentId && r.legalDocumentHash
          ? { id: r.legalDocumentId, kind: r.purpose as LegalDocumentKind, contentHash: r.legalDocumentHash }
          : null,
      source: r.source,
      occurredAt: r.occurredAt,
    }));
  }
}
