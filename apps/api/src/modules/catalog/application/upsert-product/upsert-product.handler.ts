import type { UnitOfWork } from "../../../../platform/db/index.js";
import { type AccountId, domainError, err, type DomainError, ok, type Result } from "../../../../shared-kernel/index.js";
import type { MenuRepository } from "../../domain/ports/menu.repository.js";
import { defineProduct, type Product, type ProductId, type ProductNotFound, productNotFound } from "../../domain/product.js";
import type { StoreNotFound } from "../../domain/store.js";
import type { InvalidProduct } from "../../domain/vertical/catalog-vertical-rules.js";
import type { VerticalRulesRegistry } from "../../domain/vertical/vertical-rules.registry.js";
import type { GetOwnStore } from "../get-own-store/get-own-store.handler.js";

export type ProductFields = Omit<Product, "id" | "storeId" | "available" | "archivedAt">;
export type UnknownCategory = DomainError<"UNKNOWN_CATEGORY">;

/**
 * PUT con id de la app: crea (disponible) o reemplaza el producto con sus grupos de opciones,
 * conservando la disponibilidad. Idempotente. Uno archivado no se revive.
 */
export class UpsertProduct {
  constructor(
    private readonly uow: UnitOfWork,
    private readonly ownStore: GetOwnStore,
    private readonly menu: MenuRepository,
    private readonly rules: VerticalRulesRegistry,
  ) {}

  async execute(
    owner: AccountId,
    id: ProductId,
    fields: ProductFields,
  ): Promise<Result<Product, StoreNotFound | ProductNotFound | UnknownCategory | InvalidProduct>> {
    const store = await this.ownStore.execute(owner);
    if (!store.ok) return store;
    const category = await this.menu.findCategory(fields.categoryId);
    if (category?.storeId !== store.value.id) {
      return err(domainError("invalid", "UNKNOWN_CATEGORY", "La categoría no existe en este comercio"));
    }
    const current = await this.menu.findProduct(id);
    if (current && (current.storeId !== store.value.id || current.archivedAt !== null)) return err(productNotFound());
    const product = defineProduct(
      { ...fields, id, storeId: store.value.id, available: current?.available ?? true, archivedAt: null },
      this.rules.for(store.value.vertical),
    );
    if (!product.ok) return product;
    return this.uow.run(async () => {
      await this.menu.saveProduct(product.value);
      return ok(product.value);
    });
  }
}
