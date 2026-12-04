import { and, asc, eq, isNull, sql } from "drizzle-orm";
import type { DbExecutor } from "../../../../platform/db/index.js";
import { Money } from "../../../../shared-kernel/index.js";
import type { CategoryId, MenuCategory } from "../../domain/menu-category.js";
import type { MenuRepository } from "../../domain/ports/menu.repository.js";
import type { Product, ProductId } from "../../domain/product.js";
import type { StoreId } from "../../domain/store.js";
import { menuCategories, products, stores } from "./catalog.schema.js";
import { decodeOptionGroups, encodeOptionGroups } from "./option-groups.codec.js";

const toCategory = (row: typeof menuCategories.$inferSelect): MenuCategory => ({
  id: row.id as CategoryId,
  storeId: row.storeId as StoreId,
  name: row.name,
  sortOrder: row.sortOrder,
  visible: row.visible,
});

function toProduct(row: typeof products.$inferSelect): Product {
  const price = Money.fromCents(row.priceCents);
  if (!price.ok) throw new Error(`Producto ${row.id} con precio inválido`);
  return {
    id: row.id as ProductId,
    storeId: row.storeId as StoreId,
    categoryId: row.categoryId as CategoryId,
    name: row.name,
    description: row.description,
    price: price.value,
    available: row.available,
    attributes: row.attributes,
    optionGroups: decodeOptionGroups(row.optionGroups),
    sortOrder: row.sortOrder,
    archivedAt: row.archivedAt,
  };
}

export class DrizzleMenuRepository implements MenuRepository {
  constructor(private readonly executor: DbExecutor) {}

  async menuVersion(storeId: StoreId): Promise<number> {
    const [row] = await this.executor.get().select({ v: stores.menuVersion }).from(stores).where(eq(stores.id, storeId));
    return row?.v ?? 0;
  }

  async findCategory(id: CategoryId): Promise<MenuCategory | null> {
    const [row] = await this.executor.get().select().from(menuCategories).where(eq(menuCategories.id, id));
    return row ? toCategory(row) : null;
  }

  async listCategories(storeId: StoreId): Promise<MenuCategory[]> {
    const rows = await this.executor
      .get()
      .select()
      .from(menuCategories)
      .where(eq(menuCategories.storeId, storeId))
      .orderBy(asc(menuCategories.sortOrder), asc(menuCategories.name));
    return rows.map(toCategory);
  }

  async saveCategory(category: MenuCategory): Promise<void> {
    const { id: _, storeId, ...fields } = category;
    const tx = this.executor.requireTx();
    // El `where` del upsert impide pisar una categoría de otro comercio con el mismo id.
    await tx
      .insert(menuCategories)
      .values(category)
      .onConflictDoUpdate({ target: menuCategories.id, set: { ...fields, updatedAt: sql`now()` }, where: eq(menuCategories.storeId, storeId) });
    await this.bumpVersion(storeId);
  }

  async findProduct(id: ProductId): Promise<Product | null> {
    const [row] = await this.executor.get().select().from(products).where(eq(products.id, id));
    return row ? toProduct(row) : null;
  }

  async listLiveProducts(storeId: StoreId): Promise<Product[]> {
    const rows = await this.executor
      .get()
      .select()
      .from(products)
      .where(and(eq(products.storeId, storeId), isNull(products.archivedAt)))
      .orderBy(asc(products.sortOrder), asc(products.name));
    return rows.map(toProduct);
  }

  async saveProduct(product: Product): Promise<void> {
    const { id: _, storeId, price, optionGroups, attributes, ...fields } = product;
    const values = { ...fields, attributes: { ...attributes }, priceCents: price.cents, optionGroups: encodeOptionGroups(optionGroups) };
    await this.executor
      .requireTx()
      .insert(products)
      .values({ ...values, id: product.id, storeId })
      .onConflictDoUpdate({ target: products.id, set: { ...values, updatedAt: sql`now()` }, where: eq(products.storeId, storeId) });
    await this.bumpVersion(storeId);
  }

  private async bumpVersion(storeId: StoreId): Promise<void> {
    await this.executor
      .requireTx()
      .update(stores)
      .set({ menuVersion: sql`${stores.menuVersion} + 1` })
      .where(eq(stores.id, storeId));
  }
}
