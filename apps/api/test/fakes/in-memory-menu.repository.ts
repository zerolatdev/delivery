import type { CategoryId, MenuCategory } from "../../src/modules/catalog/domain/menu-category.js";
import type { MenuRepository } from "../../src/modules/catalog/domain/ports/menu.repository.js";
import type { Product, ProductId } from "../../src/modules/catalog/domain/product.js";
import type { StoreId } from "../../src/modules/catalog/domain/store.js";

const byOrder = <T extends { sortOrder: number; name: string }>(a: T, b: T) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name);

/** Replica la tabla: un id no se reasigna a otro comercio; cada escritura sube la versión del menú. */
export class InMemoryMenuRepository implements MenuRepository {
  private readonly categories = new Map<CategoryId, MenuCategory>();
  private readonly products = new Map<ProductId, Product>();
  private readonly versions = new Map<StoreId, number>();

  async menuVersion(storeId: StoreId): Promise<number> {
    return this.versions.get(storeId) ?? 0;
  }

  async findCategory(id: CategoryId): Promise<MenuCategory | null> {
    return this.categories.get(id) ?? null;
  }

  async listCategories(storeId: StoreId): Promise<MenuCategory[]> {
    return [...this.categories.values()].filter((c) => c.storeId === storeId).sort(byOrder);
  }

  async saveCategory(category: MenuCategory): Promise<void> {
    const current = this.categories.get(category.id);
    if (current && current.storeId !== category.storeId) return;
    this.categories.set(category.id, category);
    this.bump(category.storeId);
  }

  async findProduct(id: ProductId): Promise<Product | null> {
    return this.products.get(id) ?? null;
  }

  async listLiveProducts(storeId: StoreId): Promise<Product[]> {
    return [...this.products.values()].filter((p) => p.storeId === storeId && p.archivedAt === null).sort(byOrder);
  }

  async saveProduct(product: Product): Promise<void> {
    const current = this.products.get(product.id);
    if (current && current.storeId !== product.storeId) return;
    this.products.set(product.id, product);
    this.bump(product.storeId);
  }

  private bump(storeId: StoreId): void {
    this.versions.set(storeId, (this.versions.get(storeId) ?? 0) + 1);
  }
}
