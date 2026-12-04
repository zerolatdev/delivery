/** Puerto hacia catalog: qué comercio administra la cuenta merchant. */
export interface MerchantStoreLookup {
  storeIdOf(accountId: string): Promise<string | null>;
}

export const MERCHANT_STORE_LOOKUP = Symbol("MERCHANT_STORE_LOOKUP");
