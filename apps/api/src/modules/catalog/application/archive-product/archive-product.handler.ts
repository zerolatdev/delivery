import type { UnitOfWork } from "../../../../platform/db/index.js";
import { type AccountId, ok, type Result } from "../../../../shared-kernel/index.js";
import type { MenuRepository } from "../../domain/ports/menu.repository.js";
import { archiveProduct, type ProductId } from "../../domain/product.js";
import type { StoreNotFound } from "../../domain/store.js";
import type { GetOwnStore } from "../get-own-store/get-own-store.handler.js";
import { findOwnProduct } from "../own-product.js";

/** Lo saca del menú sin borrarlo. Idempotente: uno ya archivado, ajeno o inexistente no cambia nada. */
export class ArchiveProduct {
  constructor(
    private readonly uow: UnitOfWork,
    private readonly ownStore: GetOwnStore,
    private readonly menu: MenuRepository,
    private readonly now: () => Date,
  ) {}

  async execute(owner: AccountId, id: ProductId): Promise<Result<void, StoreNotFound>> {
    const store = await this.ownStore.execute(owner);
    if (!store.ok) return store;
    const product = await findOwnProduct(this.menu, store.value.id, id);
    if (!product.ok) return ok(undefined);
    return this.uow.run(async () => {
      await this.menu.saveProduct(archiveProduct(product.value, this.now()));
      return ok(undefined);
    });
  }
}
