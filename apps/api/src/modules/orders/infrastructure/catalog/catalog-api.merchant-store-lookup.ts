import type { CatalogApi } from "../../../catalog/index.js";
import type { MerchantStoreLookup } from "../../domain/ports/merchant-store-lookup.js";

/** Adaptador del puerto de orders a la fachada de catalog. */
export class CatalogApiMerchantStoreLookup implements MerchantStoreLookup {
  constructor(private readonly catalog: CatalogApi) {}

  storeIdOf(accountId: string): Promise<string | null> {
    return this.catalog.storeIdOfOwner(accountId);
  }
}
