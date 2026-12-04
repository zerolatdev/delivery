import type { MenuCategoryDto, MenuProductDto, MoneyDto, StoreMenuResponse, StoreSummaryDto } from "@delivery/shared";
import type { Money } from "../../../../shared-kernel/index.js";
import type { StoreMenu } from "../../application/get-own-menu/get-own-menu.handler.js";
import type { Product } from "../../domain/product.js";
import { type Store, storeAvailability } from "../../domain/store.js";

const money = (m: Money): MoneyDto => ({ cents: m.cents, currency: m.currency });

export function toStoreSummary(store: Store, now: Date, deliveryFeeCents: number | null): StoreSummaryDto {
  const { isOpen, nextOpensAt } = storeAvailability(store, now);
  return {
    id: store.id,
    vertical: store.vertical,
    name: store.name,
    description: store.description,
    isOpen,
    nextOpensAt: nextOpensAt?.toISOString() ?? null,
    prepTimeMinutes: store.prepTimeMinutes,
    minimumOrder: store.minimumOrder && money(store.minimumOrder),
    deliveryFeeCents,
  };
}

const toProductDto = (p: Product): MenuProductDto => ({
  id: p.id,
  name: p.name,
  description: p.description,
  price: money(p.price),
  available: p.available,
  attributes: { ...p.attributes },
  optionGroups: p.optionGroups.map((g) => ({
    id: g.id,
    name: g.name,
    minSelect: g.minSelect,
    maxSelect: g.maxSelect,
    options: g.options.map((o) => ({ id: o.id, name: o.name, priceDelta: money(o.priceDelta), available: o.available })),
  })),
});

/** `publicView`: sin categorías ocultas ni categorías vacías (lo que ve el cliente). */
export function toMenuResponse(menu: StoreMenu, now: Date, publicView: boolean, deliveryFeeCents: number | null = null): StoreMenuResponse {
  const categories: MenuCategoryDto[] = menu.categories
    .filter((c) => !publicView || c.visible)
    .map((c) => ({
      id: c.id,
      name: c.name,
      visible: c.visible,
      products: menu.products.filter((p) => p.categoryId === c.id).map(toProductDto),
    }))
    .filter((c) => !publicView || c.products.length > 0);
  return { store: toStoreSummary(menu.store, now, deliveryFeeCents), categories, menuVersion: menu.menuVersion };
}
