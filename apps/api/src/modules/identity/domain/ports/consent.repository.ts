import type { AccountId } from "../../../../shared-kernel/index.js";
import type { ConsentEvent } from "../consent-ledger.js";

/** Dónde se dio el consentimiento. Se guarda aparte para poder borrarlo al eliminar la cuenta. */
export interface ConsentEvidence {
  readonly ip: string | null;
  readonly userAgent: string | null;
}

/** Sin update ni delete: el ledger es de solo inserción (regla 13). */
export interface ConsentRepository {
  /** Debe correr dentro de UnitOfWork.run. */
  append(accountId: AccountId, events: readonly ConsentEvent[], evidence: ConsentEvidence): Promise<void>;
  /** En orden cronológico, listo para ConsentLedger. */
  historyOf(accountId: AccountId): Promise<ConsentEvent[]>;
  /**
   * Bloquea el ledger de la cuenta hasta el fin de la transacción: leer el historial y agregar
   * eventos no se intercala con otra request de la misma cuenta. Debe correr dentro de UnitOfWork.run.
   */
  lock(accountId: AccountId): Promise<void>;
  /** Borra IP y user agent de todos sus consentimientos; los consentimientos se conservan. Dentro de UnitOfWork.run. */
  eraseEvidenceOf(accountId: AccountId): Promise<void>;
}

export const CONSENT_REPOSITORY = Symbol("CONSENT_REPOSITORY");
