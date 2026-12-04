import { err, ok, type Result } from "../../../shared-kernel/index.js";
import type { MenuRepository } from "../domain/ports/menu.repository.js";
import { type Product, type ProductId, type ProductNotFound, productNotFound } from "../domain/product.js";
import type { StoreId } from "../domain/store.js";

/** Producto vivo de ese comercio. Uno ajeno o archivado responde igual que uno inexistente. */
export async function findOwnProduct(menu: MenuRepository, storeId: StoreId, id: ProductId): Promise<Result<Product, ProductNotFound>> {
  const product = await menu.findProduct(id);
  return product && product.storeId === storeId && product.archivedAt === null ? ok(product) : err(productNotFound());
}
