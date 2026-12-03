import type { OutboxWriter } from "../../../../platform/outbox/index.js";
import type { UnitOfWork } from "../../../../platform/db/index.js";
import { type AccountId, type DomainError, domainError, err, ok, type Result } from "../../../../shared-kernel/index.js";
import { toDomainEvent } from "../../domain/events.js";
import type { AccountRepository } from "../../domain/ports/account.repository.js";
import type { ConsentRepository } from "../../domain/ports/consent.repository.js";

export type DeleteAccountError = DomainError<"ACCOUNT_NOT_FOUND">;

/**
 * Eliminación de cuenta (LOPDP, derecho de supresión). En una transacción: correo a null, roles revocados,
 * evidencia de consentimientos borrada y `identity.account_deleted` en el outbox. El resto (Supabase,
 * datos de customers) lo hacen los suscriptores del evento. Repetirlo no emite otro evento.
 */
export class DeleteAccount {
  constructor(
    private readonly uow: UnitOfWork,
    private readonly accounts: AccountRepository,
    private readonly consents: ConsentRepository,
    private readonly outbox: OutboxWriter,
    private readonly now: () => Date,
  ) {}

  execute(accountId: AccountId): Promise<Result<void, DeleteAccountError>> {
    return this.uow.run(async () => {
      await this.consents.lock(accountId);
      const account = await this.accounts.findById(accountId);
      if (!account) return err(domainError("not_found", "ACCOUNT_NOT_FOUND", "La cuenta no existe"));
      account.delete(this.now());
      await this.accounts.save(account);
      await this.consents.eraseEvidenceOf(accountId);
      await this.outbox.append(account.pullEvents().map(toDomainEvent));
      return ok(undefined);
    });
  }
}
