import type { CatalogApi } from "../../../catalog/index.js";
import type { CheckoutLineRequest, MenuPricer, MenuPricing } from "../../domain/ports/menu-pricer.js";

/** Adaptador del puerto de orders a la fachada de catalog. */
export class CatalogApiMenuPricer implements MenuPricer {
  constructor(private readonly catalog: CatalogApi) {}

  price(storeId: string, lines: readonly CheckoutLineRequest[], now: Date): Promise<MenuPricing | null> {
    return this.catalog.priceSelection(storeId, lines, now);
  }
}
