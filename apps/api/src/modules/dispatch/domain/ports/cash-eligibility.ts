/** Si el repartidor puede tomar más pedidos en efectivo (finance conoce su deuda y el tope). */
export interface CashEligibility {
  canTakeCash(courierId: string): Promise<boolean>;
}

export const CASH_ELIGIBILITY = Symbol("CASH_ELIGIBILITY");
