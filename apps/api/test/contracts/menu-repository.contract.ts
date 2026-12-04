import { v7 as uuidv7 } from "uuid";
import { beforeAll, describe, expect, it } from "vitest";
import type { CategoryId, MenuCategory } from "../../src/modules/catalog/domain/menu-category.js";
import type { MenuRepository } from "../../src/modules/catalog/domain/ports/menu.repository.js";
import { archiveProduct, type OptionGroupId, type OptionId, type Product, type ProductId } from "../../src/modules/catalog/domain/product.js";
import type { StoreId } from "../../src/modules/catalog/domain/store.js";
import { Money } from "../../src/shared-kernel/index.js";

const usd = (cents: number) => {
  const r = Money.fromCents(cents);
  if (!r.ok) throw new Error("monto");
  return r.value;
};

export const categoryFixture = (storeId: StoreId, sortOrder = 0, name = "Platos fuertes"): MenuCategory => ({
  id: uuidv7() as CategoryId,
  storeId,
  name,
  sortOrder,
  visible: true,
});

export const productFixture = (category: MenuCategory, sortOrder = 0, name = "Seco de chivo"): Product => ({
  id: uuidv7() as ProductId,
  storeId: category.storeId,
  categoryId: category.id,
  name,
  description: null,
  price: usd(450),
  available: true,
  attributes: { spicyLevel: 1 },
  optionGroups: [
    {
      id: uuidv7() as OptionGroupId,
      name: "Tamaño",
      minSelect: 1,
      maxSelect: 1,
      options: [
        { id: uuidv7() as OptionId, name: "Normal", priceDelta: usd(0), available: true },
        { id: uuidv7() as OptionId, name: "Grande", priceDelta: usd(150), available: false },
      ],
    },
  ],
  sortOrder,
  archivedAt: null,
});

export interface MenuRepositoryHarness {
  readonly repo: MenuRepository;
  /** Crea un comercio (las tablas del menú tienen FK al comercio). */
  newStore(): Promise<StoreId>;
  /** Corre `work` dentro de una transacción (el fake no las necesita). */
  inTx<T>(work: () => Promise<T>): Promise<T>;
}

// Suite de contrato (regla L de CLAUDE.md): el fake y el adaptador real deben pasarla igual.
export function menuRepositoryContract(name: string, setup: () => Promise<MenuRepositoryHarness>): void {
  describe(`${name} cumple el contrato de MenuRepository`, () => {
    let h: MenuRepositoryHarness;
    beforeAll(async () => {
      h = await setup();
    });

    it("guarda y lee categorías ordenadas; actualizar no duplica", async () => {
      const store = await h.newStore();
      const drinks = categoryFixture(store, 2, "Bebidas");
      const mains = categoryFixture(store, 1);
      await h.inTx(() => h.repo.saveCategory(drinks));
      await h.inTx(() => h.repo.saveCategory(mains));
      await h.inTx(() => h.repo.saveCategory({ ...drinks, visible: false }));
      expect(await h.repo.listCategories(store)).toEqual([mains, { ...drinks, visible: false }]);
      expect(await h.repo.findCategory(mains.id)).toEqual(mains);
    });

    it("guarda y lee un producto con sus opciones; lista solo los no archivados", async () => {
      const store = await h.newStore();
      const category = categoryFixture(store);
      await h.inTx(() => h.repo.saveCategory(category));
      const b = productFixture(category, 1, "Tigrillo");
      const a = productFixture(category, 0);
      const archived = archiveProduct(productFixture(category, 2, "Bolón"), new Date("2026-12-07T17:00:00.000Z"));
      for (const p of [b, a, archived]) await h.inTx(() => h.repo.saveProduct(p));
      expect(await h.repo.findProduct(a.id)).toEqual(a);
      expect(await h.repo.findProduct(archived.id)).toEqual(archived);
      expect(await h.repo.listLiveProducts(store)).toEqual([a, b]);
    });

    it("cada escritura sube la versión del menú del comercio", async () => {
      const store = await h.newStore();
      const category = categoryFixture(store);
      await h.inTx(() => h.repo.saveCategory(category));
      const product = productFixture(category);
      await h.inTx(() => h.repo.saveProduct(product));
      await h.inTx(() => h.repo.saveProduct({ ...product, available: false }));
      expect(await h.repo.menuVersion(store)).toBe(3);
    });

    it("no reasigna a otro comercio un id existente", async () => {
      const mine = await h.newStore();
      const other = await h.newStore();
      const category = categoryFixture(mine);
      await h.inTx(() => h.repo.saveCategory(category));
      const product = productFixture(category);
      await h.inTx(() => h.repo.saveProduct(product));
      const theirs = categoryFixture(other);
      await h.inTx(() => h.repo.saveCategory(theirs));
      await h.inTx(() => h.repo.saveCategory({ ...category, storeId: other, name: "Robada" }));
      await h.inTx(() => h.repo.saveProduct({ ...product, storeId: other, categoryId: theirs.id, name: "Robado" }));
      expect(await h.repo.findCategory(category.id)).toEqual(category);
      expect(await h.repo.findProduct(product.id)).toEqual(product);
    });
  });
}
