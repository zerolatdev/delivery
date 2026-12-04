import { describe, expect, it } from "vitest";
import { addLine, type Cart, cartSummary, EMPTY_CART, type NewLine, selectionComplete, setQuantity, toCheckoutLines, toggleOption } from "./cart";

const asadero = { id: "s1", name: "Asadero" };
const pollo: NewLine = {
  productId: "p1",
  name: "Pollo",
  unitPriceCents: 500,
  options: [
    { optionId: "o-queso", name: "Queso", priceDeltaCents: 75 },
    { optionId: "o-entero", name: "Entero", priceDeltaCents: 400 },
  ],
  quantity: 1,
  note: null,
};
const cartOf = (...lines: NewLine[]): Cart =>
  lines.reduce<Cart>((cart, line) => {
    const r = addLine(cart, asadero, line);
    if (!("cart" in r)) throw new Error("conflicto");
    return r.cart;
  }, EMPTY_CART);

describe("carrito", () => {
  it("suma cantidades de la misma elección sin importar el orden de las opciones", () => {
    const reordered = { ...pollo, options: [...pollo.options].reverse() };
    const cart = cartOf(pollo, reordered);
    expect(cart.lines.map((l) => l.quantity)).toEqual([2]);
    expect(cartSummary(cart)).toEqual({ itemCount: 2, subtotalCents: 1950 });
  });

  it("otra nota u otras opciones son otra línea; la cantidad no pasa de 50", () => {
    const cart = cartOf(pollo, { ...pollo, note: "sin sal" }, { ...pollo, options: [], quantity: 60 });
    expect(cart.lines.map((l) => l.quantity)).toEqual([1, 1, 50]);
  });

  it("no mezcla comercios: avisa el conflicto con el nombre del comercio actual", () => {
    expect(addLine(cartOf(pollo), { id: "s2", name: "Pizzería" }, pollo)).toEqual({ conflict: "OTHER_STORE", currentStore: "Asadero" });
  });

  it("cantidad 0 borra la línea y el carrito vacío olvida el comercio", () => {
    const cart = cartOf(pollo);
    expect(setQuantity(cart, cart.lines[0]!.key, 3).lines[0]?.quantity).toBe(3);
    expect(setQuantity(cart, cart.lines[0]!.key, 0)).toEqual(EMPTY_CART);
  });

  it("arma las líneas del contrato de checkout", () => {
    expect(toCheckoutLines(cartOf({ ...pollo, note: "sin sal" }))).toEqual([
      { productId: "p1", quantity: 1, optionIds: ["o-queso", "o-entero"], note: "sin sal" },
    ]);
  });
});

describe("elección de opciones", () => {
  const groups = [
    { id: "size", minSelect: 1, maxSelect: 1 },
    { id: "extras", minSelect: 0, maxSelect: 2 },
  ];
  it("exige el mínimo y respeta el máximo de cada grupo", () => {
    expect(selectionComplete(groups, {})).toBe(false);
    expect(selectionComplete(groups, { size: ["a"] })).toBe(true);
    expect(selectionComplete(groups, { size: ["a"], extras: ["x", "y", "z"] })).toBe(false);
  });
  it("«elige 1» reemplaza; los demás alternan sin pasar el máximo", () => {
    expect(toggleOption(["a"], "b", 1)).toEqual(["b"]);
    expect(toggleOption(["x", "y"], "z", 2)).toEqual(["x", "y"]);
    expect(toggleOption(["x", "y"], "x", 2)).toEqual(["y"]);
  });
});
