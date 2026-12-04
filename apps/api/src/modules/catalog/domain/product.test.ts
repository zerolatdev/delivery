import { describe, expect, it } from "vitest";
import { Money } from "../../../shared-kernel/index.js";
import type { CategoryId } from "./menu-category.js";
import { defineCategory } from "./menu-category.js";
import {
  archiveProduct,
  defineProduct,
  type OptionGroup,
  type OptionGroupId,
  type OptionId,
  type Product,
  type ProductId,
  setProductAvailability,
} from "./product.js";
import type { StoreId } from "./store.js";
import { RestaurantRules } from "./vertical/restaurant.rules.js";
import { VerticalRulesRegistry } from "./vertical/vertical-rules.registry.js";

const usd = (cents: number) => {
  const r = Money.fromCents(cents);
  if (!r.ok) throw new Error("monto");
  return r.value;
};
const rules = new RestaurantRules();
const size: OptionGroup = {
  id: "g1" as OptionGroupId,
  name: " Tamaño ",
  minSelect: 1,
  maxSelect: 1,
  options: [
    { id: "o1" as OptionId, name: "Normal", priceDelta: usd(0), available: true },
    { id: "o2" as OptionId, name: "Grande", priceDelta: usd(100), available: true },
  ],
};
const product: Product = {
  id: "p1" as ProductId,
  storeId: "s1" as StoreId,
  categoryId: "c1" as CategoryId,
  name: "  Seco de   chivo ",
  description: "",
  price: usd(450),
  available: true,
  attributes: { dietary: ["gluten_free"], spicyLevel: 1 },
  optionGroups: [size],
  sortOrder: 0,
  archivedAt: null,
};
const code = (r: { ok: boolean; error?: { code: string } }) => (r.ok ? null : r.error?.code);

describe("defineProduct", () => {
  it("normaliza nombres y descripción vacía", () => {
    const r = defineProduct(product, rules);
    expect(r.ok && r.value).toMatchObject({ name: "Seco de chivo", description: null, optionGroups: [{ name: "Tamaño" }] });
  });

  it.each<[string, Partial<Product>]>([
    ["nombre corto", { name: "A" }],
    ["orden negativo", { sortOrder: -1 }],
    ["atributo desconocido", { attributes: { halal: true } }],
    ["grupo con mínimo mayor que máximo", { optionGroups: [{ ...size, minSelect: 2, maxSelect: 1 }] }],
    ["grupo con máximo mayor que sus opciones", { optionGroups: [{ ...size, maxSelect: 3 }] }],
    ["grupo sin opciones", { optionGroups: [{ ...size, minSelect: 0, maxSelect: 1, options: [] }] }],
    ["ids repetidos entre grupos", { optionGroups: [size, { ...size, id: "g2" as OptionGroupId }] }],
  ])("rechaza %s", (_, change) => {
    expect(code(defineProduct({ ...product, ...change }, rules))).toBe("INVALID_PRODUCT");
  });

  it("disponibilidad y archivo", () => {
    const now = new Date("2026-12-07T12:00:00Z");
    expect(setProductAvailability(product, false).available).toBe(false);
    const archived = archiveProduct(product, now);
    expect(archiveProduct(archived, new Date("2027-01-01T00:00:00Z")).archivedAt).toEqual(now);
  });
});

describe("RestaurantRules", () => {
  it.each([
    [{}, {}],
    [{ spicyLevel: 3 }, { spicyLevel: 3 }],
    [{ dietary: ["vegan", "gluten_free"] }, { dietary: ["gluten_free", "vegan"] }],
  ])("acepta %o", (raw, expected) => {
    const r = rules.validateAttributes(raw);
    expect(r.ok && r.value).toEqual(expected);
  });

  it.each([{ spicyLevel: 4 }, { spicyLevel: 1.5 }, { dietary: ["keto"] }, { dietary: ["vegan", "vegan"] }, { dietary: "vegan" }])(
    "rechaza %o",
    (raw) => expect(code(rules.validateAttributes(raw))).toBe("INVALID_PRODUCT"),
  );
});

describe("VerticalRulesRegistry", () => {
  it("entrega las reglas del rubro registrado", () => {
    expect(new VerticalRulesRegistry([rules]).for("restaurant")).toBe(rules);
  });
  it("un rubro sin reglas es un error de configuración", () => {
    expect(() => new VerticalRulesRegistry([]).for("restaurant")).toThrow();
  });
});

describe("defineCategory", () => {
  const category = { id: "c1" as CategoryId, storeId: "s1" as StoreId, name: " Bebidas ", sortOrder: 1, visible: true };
  it("normaliza el nombre", () => {
    const r = defineCategory(category);
    expect(r.ok && r.value.name).toBe("Bebidas");
  });
  it("rechaza nombre vacío u orden negativo", () => {
    expect(code(defineCategory({ ...category, name: "  " }))).toBe("INVALID_CATEGORY");
    expect(code(defineCategory({ ...category, sortOrder: -1 }))).toBe("INVALID_CATEGORY");
  });
});
