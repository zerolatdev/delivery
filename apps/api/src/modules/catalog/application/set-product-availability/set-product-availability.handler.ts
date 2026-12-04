import type { UnitOfWork } from "../../../../platform/db/index.js";
import { type AccountId, ok, type Result } from "../../../../shared-kernel/index.js";
import type { MenuRepository } from "../../domain/ports/menu.repository.js";
import { type ProductId, type ProductNotFound, setProductAvailability } from "../../domain/product.js";
import type { StoreNotFound } from "../../domain/store.js";
import type { GetOwnStore } from "../get-own-store/get-own-store.handler.js";
import { findOwnProduct } from "../own-product.js";

/** «Agotado» / «disponible». Idempotente. */
export class SetProductAvailability {
  constructor(
    private readonly uow: UnitOfWork,
    private readonly ownStore: GetOwnStore,
    private readonly menu: MenuRepository,
  ) {}

  async execute(owner: AccountId, id: ProductId, available: boolean): Promise<Result<void, StoreNotFound | ProductNotFound>> {
    const store = await this.ownStore.execute(owner);
    if (!store.ok) return store;
    const product = await findOwnProduct(this.menu, store.value.id, id);
    if (!product.ok) return product;
    if (product.value.available === available) return ok(undefined);
    return this.uow.run(async () => {
      await this.menu.saveProduct(setProductAvailability(product.value, available));
      return ok(undefined);
    });
  }
}
