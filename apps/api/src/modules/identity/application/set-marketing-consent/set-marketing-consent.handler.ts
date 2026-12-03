import type { ConsentSource } from "@delivery/shared";
import type { UnitOfWork } from "../../../../platform/db/index.js";
import { type AccountId, ok, type Result } from "../../../../shared-kernel/index.js";
import { ConsentLedger } from "../../domain/consent-ledger.js";
import type { ConsentEvidence, ConsentRepository } from "../../domain/ports/consent.repository.js";
import type { LegalCatalog } from "../../domain/ports/legal-catalog.js";
import { consentStateOf, type ConsentStateView } from "../consents/consent-state.js";

export interface SetMarketingConsentCommand {
  readonly accountId: AccountId;
  readonly granted: boolean;
  readonly source: ConsentSource;
  readonly evidence: ConsentEvidence;
}

/** Dar o retirar marketing. Repetir el mismo valor no agrega evento (PUT idempotente). */
export class SetMarketingConsent {
  constructor(
    private readonly uow: UnitOfWork,
    private readonly consents: ConsentRepository,
    private readonly legalCatalog: LegalCatalog,
    private readonly now: () => Date,
  ) {}

  async execute(cmd: SetMarketingConsentCommand): Promise<Result<ConsentStateView, never>> {
    const current = await this.legalCatalog.current();
    return this.uow.run(async () => {
      await this.consents.lock(cmd.accountId);
      const ledger = new ConsentLedger(await this.consents.historyOf(cmd.accountId));
      const event = ledger.setMarketing(cmd.granted, cmd.source, this.now());
      if (event) await this.consents.append(cmd.accountId, [event], cmd.evidence);
      return ok(consentStateOf(ledger, current));
    });
  }
}
