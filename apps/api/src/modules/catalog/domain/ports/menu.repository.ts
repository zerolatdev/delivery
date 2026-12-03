import type { CategoryId, MenuCategory } from "../menu-category.js";
import type { Product, ProductId } from "../product.js";
import type { StoreId } from "../store.js";

/**
 * Categorías y productos de un comercio. Cada escritura sube la versión del menú del comercio
 * en la misma transacción (las escrituras exigen UnitOfWork).
 */
export interface MenuRepository {
  /** Sube con cada cambio; el checkout la compara para detectar precios viejos. */
  menuVersion(storeId: StoreId): Promise<number>;
  /** Por id, sea del comercio que sea: el caso de uso verifica la propiedad. */
  findCategory(id: CategoryId): Promise<MenuCategory | null>;
  /** Por orden y luego nombre. */
  listCategories(storeId: StoreId): Promise<MenuCategory[]>;
  saveCategory(category: MenuCategory): Promise<void>;
  /** Por id, incluso archivado. */
  findProduct(id: ProductId): Promise<Product | null>;
  /** Productos no archivados del comercio, por orden y luego nombre. */
  listLiveProducts(storeId: StoreId): Promise<Product[]>;
  saveProduct(product: Product): Promise<void>;
}

export const MENU_REPOSITORY = Symbol("MENU_REPOSITORY");
