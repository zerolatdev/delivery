import type { UnitOfWork } from "../../../../platform/db/index.js";
import { type AccountId, err, ok, type Result } from "../../../../shared-kernel/index.js";
import { type CategoryId, type CategoryNotFound, categoryNotFound, defineCategory, type InvalidCategory, type MenuCategory } from "../../domain/menu-category.js";
import type { MenuRepository } from "../../domain/ports/menu.repository.js";
import type { StoreNotFound } from "../../domain/store.js";
import type { GetOwnStore } from "../get-own-store/get-own-store.handler.js";

export type CategoryFields = Pick<MenuCategory, "name" | "sortOrder" | "visible">;

/** PUT con id de la app: crea o reemplaza. Idempotente. */
export class UpsertCategory {
  constructor(
    private readonly uow: UnitOfWork,
    private readonly ownStore: GetOwnStore,
    private readonly menu: MenuRepository,
  ) {}

  async execute(
    owner: AccountId,
    id: CategoryId,
    fields: CategoryFields,
  ): Promise<Result<MenuCategory, StoreNotFound | CategoryNotFound | InvalidCategory>> {
    const store = await this.ownStore.execute(owner);
    if (!store.ok) return store;
    const current = await this.menu.findCategory(id);
    if (current && current.storeId !== store.value.id) return err(categoryNotFound());
    const category = defineCategory({ id, storeId: store.value.id, ...fields });
    if (!category.ok) return category;
    return this.uow.run(async () => {
      await this.menu.saveCategory(category.value);
      return ok(category.value);
    });
  }
}
