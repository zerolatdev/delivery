import type { ConsentSource } from "@delivery/shared";
import type { UnitOfWork } from "../../../../platform/db/index.js";
import { type AccountId, ok, type Result } from "../../../../shared-kernel/index.js";
import { type ConsentError, ConsentLedger } from "../../domain/consent-ledger.js";
import type { ConsentEvidence, ConsentRepository } from "../../domain/ports/consent.repository.js";
import type { LegalCatalog } from "../../domain/ports/legal-catalog.js";
import { consentStateOf, type ConsentStateView } from "../consents/consent-state.js";

export interface AcceptLegalDocumentsCommand {
  readonly accountId: AccountId;
  readonly documentIds: readonly string[];
  readonly source: ConsentSource;
  readonly evidence: ConsentEvidence;
}

/**
 * Re-aceptación tras publicar una versión nueva. Los ids deben ser exactamente las versiones vigentes
 * (LEGAL_DOCUMENT_OUTDATED si la app mostró un texto viejo). Lo ya aceptado no se repite.
 */
export class AcceptLegalDocuments {
  constructor(
    private readonly uow: UnitOfWork,
    private readonly consents: ConsentRepository,
    private readonly legalCatalog: LegalCatalog,
    private readonly now: () => Date,
  ) {}

  async execute(cmd: AcceptLegalDocumentsCommand): Promise<Result<ConsentStateView, ConsentError>> {
    const current = await this.legalCatalog.current();
    return this.uow.run(async () => {
      await this.consents.lock(cmd.accountId);
      const ledger = new ConsentLedger(await this.consents.historyOf(cmd.accountId));
      const accepted = ledger.acceptLegalDocuments(cmd.documentIds, current, cmd.source, this.now());
      if (!accepted.ok) return accepted;
      await this.consents.append(cmd.accountId, accepted.value, cmd.evidence);
      return ok(consentStateOf(ledger, current));
    });
  }
}
