import { type AccountId, domainError, err, ok, type DomainError, type Result } from "../../../../shared-kernel/index.js";
import type { AccountView } from "../../domain/account-access.js";
import { ConsentLedger } from "../../domain/consent-ledger.js";
import type { AccountReader } from "../../domain/ports/account-reader.js";
import type { ConsentRepository } from "../../domain/ports/consent.repository.js";
import type { LegalCatalog } from "../../domain/ports/legal-catalog.js";
import { consentStateOf, type ConsentStateView } from "../consents/consent-state.js";

export interface MeView extends AccountView {
  readonly consents: ConsentStateView;
}

export class GetMe {
  constructor(
    private readonly accounts: AccountReader,
    private readonly consents: ConsentRepository,
    private readonly legalCatalog: LegalCatalog,
  ) {}

  async execute(accountId: AccountId): Promise<Result<MeView, DomainError<"ACCOUNT_NOT_FOUND">>> {
    const account = await this.accounts.findById(accountId);
    if (!account) return err(domainError("not_found", "ACCOUNT_NOT_FOUND", "La cuenta no existe"));
    const [history, current] = await Promise.all([this.consents.historyOf(accountId), this.legalCatalog.current()]);
    return ok({ ...account, consents: consentStateOf(new ConsentLedger(history), current) });
  }
}
