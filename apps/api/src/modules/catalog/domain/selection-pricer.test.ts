import { describe, expect, it } from "vitest";
import { Money } from "../../../shared-kernel/index.js";
import type { CategoryId } from "./menu-category.js";
import type { OptionGroupId, OptionId, Product, ProductId } from "./product.js";
import { priceSelection } from "./selection-pricer.js";
import type { StoreId } from "./store.js";

const usd = (cents: number) => {
  const r = Money.fromCents(cents);
  if (!r.ok) throw new Error("monto");
  return r.value;
};
const store = "s1" as StoreId;

const pollo: Product = {
  id: "p1" as ProductId,
  storeId: store,
  categoryId: "c1" as CategoryId,
  name: "Pollo asado",
  description: null,
  price: usd(500),
  available: true,
  attributes: {},
  sortOrder: 0,
  archivedAt: null,
  optionGroups: [
    {
      id: "g-size" as OptionGroupId,
      name: "Tamaño",
      minSelect: 1,
      maxSelect: 1,
      options: [
        { id: "o-half" as OptionId, name: "Medio", priceDelta: usd(0), available: true },
        { id: "o-whole" as OptionId, name: "Entero", priceDelta: usd(400), available: true },
      ],
    },
    {
      id: "g-extra" as OptionGroupId,
      name: "Extras",
      minSelect: 0,
      maxSelect: 2,
      options: [
        { id: "o-cheese" as OptionId, name: "Queso", priceDelta: usd(75), available: true },
        { id: "o-bacon" as OptionId, name: "Tocino", priceDelta: usd(100), available: false },
        { id: "o-egg" as OptionId, name: "Huevo", priceDelta: usd(50), available: true },
      ],
    },
  ],
};
const cola: Product = { ...pollo, id: "p2" as ProductId, name: "Cola", price: usd(100), optionGroups: [] };
const menu = [pollo, cola];

const codes = (lines: Parameters<typeof priceSelection>[2], products = menu) =>
  priceSelection(store, products, lines).issues.map((i) => [i.lineIndex, i.code]);

describe("priceSelection", () => {
  it("copia nombre y precios con las opciones en el orden del menú", () => {
    const result = priceSelection(store, menu, [
      { productId: "p1", quantity: 2, optionIds: ["o-cheese", "o-whole"], note: " sin sal " },
      { productId: "p2", quantity: 1, optionIds: [] },
    ]);
    expect(result.issues).toEqual([]);
    expect(result.lines.map((l) => [l.name, l.unitPrice.cents, l.options.map((o) => [o.name, o.priceDelta.cents]), l.quantity, l.note])).toEqual([
      ["Pollo asado", 500, [["Entero", 400], ["Queso", 75]], 2, "sin sal"],
      ["Cola", 100, [], 1, null],
    ]);
  });

  it.each([
    ["producto de otro comercio", [{ ...cola, storeId: "s2" as StoreId }], "p2", [], "PRODUCT_NOT_FOUND"],
    ["producto archivado", [{ ...cola, archivedAt: new Date() }], "p2", [], "PRODUCT_NOT_FOUND"],
    ["producto inexistente", menu, "p9", [], "PRODUCT_NOT_FOUND"],
    ["producto agotado", [{ ...cola, available: false }], "p2", [], "PRODUCT_UNAVAILABLE"],
    ["opción agotada", menu, "p1", ["o-half", "o-bacon"], "OPTION_UNAVAILABLE"],
    ["falta elegir tamaño", menu, "p1", [], "INVALID_OPTION_SELECTION"],
    ["dos tamaños", menu, "p1", ["o-half", "o-whole"], "INVALID_OPTION_SELECTION"],
    ["opción de otro producto", menu, "p2", ["o-half"], "INVALID_OPTION_SELECTION"],
    ["opción repetida", menu, "p1", ["o-half", "o-cheese", "o-cheese"], "INVALID_OPTION_SELECTION"],
  ] as const)("%s → %s", (_name, products, productId, optionIds, code) => {
    expect(codes([{ productId, quantity: 1, optionIds }], [...products])).toEqual([[0, code]]);
  });

  it("devuelve todos los problemas juntos y conserva las líneas válidas", () => {
    const result = priceSelection(store, menu, [
      { productId: "p2", quantity: 1, optionIds: [] },
      { productId: "p1", quantity: 1, optionIds: ["o-bacon", "o-cheese", "o-egg"] },
      { productId: "p9", quantity: 1, optionIds: [] },
    ]);
    expect(result.issues.map((i) => [i.lineIndex, i.code, i.message])).toEqual([
      [1, "INVALID_OPTION_SELECTION", "«Tamaño»: elige 1"],
      [1, "INVALID_OPTION_SELECTION", "«Extras»: elige de 0 a 2"],
      [1, "OPTION_UNAVAILABLE", "«Tocino» está agotado"],
      [2, "PRODUCT_NOT_FOUND", "El producto ya no está en el menú"],
    ]);
    expect(result.lines.map((l) => l.productId)).toEqual(["p2"]);
  });
});
