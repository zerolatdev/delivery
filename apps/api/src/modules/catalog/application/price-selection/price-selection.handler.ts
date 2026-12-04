import { z } from "zod";
import type { SelectionQuote } from "../../catalog.api.js";
import type { MenuRepository } from "../../domain/ports/menu.repository.js";
import type { StoreRepository } from "../../domain/ports/store.repository.js";
import { priceSelection, type SelectionLine } from "../../domain/selection-pricer.js";
import { type StoreId, storeAvailability } from "../../domain/store.js";

/** Caso de uso detrás de `CatalogApi.priceSelection` (lo llama orders en el checkout). */
export class PriceSelection {
  constructor(
    private readonly stores: StoreRepository,
    private readonly menu: MenuRepository,
  ) {}

  async execute(storeId: string, lines: readonly SelectionLine[], now: Date): Promise<SelectionQuote | null> {
    if (!z.uuid().safeParse(storeId).success) return null;
    const store = await this.stores.findById(storeId as StoreId);
    if (!store || store.status !== "active") return null;
    const [products, menuVersion] = await Promise.all([this.menu.listLiveProducts(store.id), this.menu.menuVersion(store.id)]);
    const priced = priceSelection(store.id, products, lines);
    return {
      store: {
        id: store.id,
        name: store.name,
        vertical: store.vertical,
        location: store.location,
        isOpen: storeAvailability(store, now).isOpen,
        minimumOrder: store.minimumOrder,
      },
      menuVersion,
      lines: priced.lines,
      issues: priced.issues,
    };
  }
}
