import { err, ok, type Result } from "../../../../shared-kernel/index.js";
import type { MenuRepository } from "../../domain/ports/menu.repository.js";
import type { StoreRepository } from "../../domain/ports/store.repository.js";
import { type StoreId, type StoreNotFound, storeNotFound } from "../../domain/store.js";
import type { StoreMenu } from "../get-own-menu/get-own-menu.handler.js";

/** Menú público. Un comercio en borrador o suspendido responde igual que uno inexistente. */
export class GetStoreMenu {
  constructor(
    private readonly stores: StoreRepository,
    private readonly menu: MenuRepository,
  ) {}

  async execute(id: StoreId): Promise<Result<StoreMenu, StoreNotFound>> {
    const store = await this.stores.findById(id);
    if (store?.status !== "active") return err(storeNotFound());
    const [categories, products, menuVersion] = await Promise.all([
      this.menu.listCategories(id),
      this.menu.listLiveProducts(id),
      this.menu.menuVersion(id),
    ]);
    return ok({ store, categories, products, menuVersion });
  }
}
