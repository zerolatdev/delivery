import type { AccountId } from "../../../../shared-kernel/index.js";

/** Supresión física de todo lo que customers guarda de una cuenta (perfil y direcciones, también las soft-deleted). */
export interface CustomerDataEraser {
  /** Idempotente. Debe correr dentro de UnitOfWork.run. */
  eraseAllOf(accountId: AccountId): Promise<void>;
}

export const CUSTOMER_DATA_ERASER = Symbol("CUSTOMER_DATA_ERASER");
