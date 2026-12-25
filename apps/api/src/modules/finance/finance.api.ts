import type { FixOrderTermsInput } from "./application/fix-order-terms/fix-order-terms.handler.js";
import type { OrderTerms } from "./domain/order-terms.js";

export type { FixOrderTermsInput, OrderTerms };

/** Fachada de finance para otros módulos. */
export interface FinanceApi {
  /** Lo llama dispatch al abrir la entrega. Idempotente: repetir devuelve las condiciones ya fijadas. */
  fixOrderTerms(input: FixOrderTermsInput): Promise<OrderTerms>;
  /** `false` si su deuda llegó al tope: dispatch no le deja aceptar entregas nuevas. */
  courierCanTakeCash(courierId: string): Promise<boolean>;
}

export const FINANCE_API = Symbol("FINANCE_API");
