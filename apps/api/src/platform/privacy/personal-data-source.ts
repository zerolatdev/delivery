import type { AccountId } from "../../shared-kernel/index.js";

/** Lo que un módulo guarda de una persona, para la exportación (Strategy + registro, regla 8). */
export interface PersonalDataSource {
  /** Clave de la sección en la exportación: "account", "customer", "orders"... */
  readonly section: string;
  /** JSON serializable con datos tal como se guardan, sin datos inferidos ni de otras cuentas. */
  exportFor(accountId: AccountId): Promise<unknown>;
}

export const PERSONAL_DATA_SOURCES = Symbol("PERSONAL_DATA_SOURCES");
