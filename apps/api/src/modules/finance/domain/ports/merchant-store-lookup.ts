export interface MerchantStoreLookup {
  /** Comercio de la cuenta merchant; `null` si no tiene. */
  storeIdOf(accountId: string): Promise<string | null>;
}

export const MERCHANT_STORE_LOOKUP = Symbol("FINANCE_MERCHANT_STORE_LOOKUP");
