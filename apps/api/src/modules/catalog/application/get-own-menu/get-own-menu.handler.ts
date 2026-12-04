import { type AccountId, ok, type Result } from "../../../../shared-kernel/index.js";
import type { MenuCategory } from "../../domain/menu-category.js";
import type { MenuRepository } from "../../domain/ports/menu.repository.js";
import type { Product } from "../../domain/product.js";
import type { Store, StoreNotFound } from "../../domain/store.js";
import type { GetOwnStore } from "../get-own-store/get-own-store.handler.js";

export interface StoreMenu {
  readonly store: Store;
  readonly categories: readonly MenuCategory[];
  readonly products: readonly Product[];
  readonly menuVersion: number;
}

/** Menú completo del comercio para editarlo: incluye categorías ocultas y productos agotados. */
export class GetOwnMenu {
  constructor(
    private readonly ownStore: GetOwnStore,
    private readonly menu: MenuRepository,
  ) {}

  async execute(owner: AccountId): Promise<Result<StoreMenu, StoreNotFound>> {
    const store = await this.ownStore.execute(owner);
    if (!store.ok) return store;
    const id = store.value.id;
    const [categories, products, menuVersion] = await Promise.all([
      this.menu.listCategories(id),
      this.menu.listLiveProducts(id),
      this.menu.menuVersion(id),
    ]);
    return ok({ store: store.value, categories, products, menuVersion });
  }
}
