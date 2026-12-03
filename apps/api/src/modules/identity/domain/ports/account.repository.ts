import type { Account } from "../account.js";
import type { Email } from "../email.js";

/** Escrituras de la cuenta. Las lecturas del guard siguen en AccountReader (I de SOLID). */
export interface AccountRepository {
  findByEmail(email: Email): Promise<Account | null>;
  /** Inserta la cuenta `pending` si el correo no existe; si existe no hace nada. */
  insertPending(account: Account): Promise<{ created: boolean }>;
  /** Estado, fechas, correo y roles. */
  save(account: Account): Promise<void>;
}

export const ACCOUNT_REPOSITORY = Symbol("ACCOUNT_REPOSITORY");
