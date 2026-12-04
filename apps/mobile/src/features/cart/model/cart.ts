import type { CheckoutLine } from "@delivery/shared";

export const MAX_QUANTITY = 50;

export interface CartOption {
  readonly optionId: string;
  readonly name: string;
  readonly priceDeltaCents: number;
}

/** Copia local para mostrar el carrito; el precio que vale es el que cotiza el servidor. */
export interface CartLine {
  readonly key: string;
  readonly productId: string;
  readonly name: string;
  readonly unitPriceCents: number;
  readonly options: readonly CartOption[];
  readonly quantity: number;
  readonly note: string | null;
}

/** Un carrito por comercio: el pedido sale de un solo comercio. */
export interface Cart {
  readonly store: { readonly id: string; readonly name: string } | null;
  readonly lines: readonly CartLine[];
}

export const EMPTY_CART: Cart = { store: null, lines: [] };

export type NewLine = Omit<CartLine, "key">;

/** Mismo producto, mismas opciones y misma nota = la misma línea (se suman las cantidades). */
const keyOf = (line: NewLine) => [line.productId, ...line.options.map((o) => o.optionId).sort(), line.note ?? ""].join("|");

export type AddResult = { readonly cart: Cart } | { readonly conflict: "OTHER_STORE"; readonly currentStore: string };

export function addLine(cart: Cart, store: { id: string; name: string }, line: NewLine): AddResult {
  if (cart.store && cart.store.id !== store.id && cart.lines.length > 0) {
    return { conflict: "OTHER_STORE", currentStore: cart.store.name };
  }
  const key = keyOf(line);
  const existing = cart.lines.find((l) => l.key === key);
  const lines = existing
    ? cart.lines.map((l) => (l.key === key ? { ...l, quantity: Math.min(MAX_QUANTITY, l.quantity + line.quantity) } : l))
    : [...(cart.store?.id === store.id ? cart.lines : []), { ...line, key, quantity: Math.min(MAX_QUANTITY, line.quantity) }];
  return { cart: { store, lines } };
}

/** 0 borra la línea; el carrito vacío olvida el comercio. */
export function setQuantity(cart: Cart, key: string, quantity: number): Cart {
  const lines =
    quantity <= 0
      ? cart.lines.filter((l) => l.key !== key)
      : cart.lines.map((l) => (l.key === key ? { ...l, quantity: Math.min(MAX_QUANTITY, Math.floor(quantity)) } : l));
  return lines.length === 0 ? EMPTY_CART : { ...cart, lines };
}

export const lineTotalCents = (l: CartLine) => (l.unitPriceCents + l.options.reduce((s, o) => s + o.priceDeltaCents, 0)) * l.quantity;

/** Estimación para la barra del carrito (sin envío). */
export function cartSummary(cart: Cart): { itemCount: number; subtotalCents: number } {
  return {
    itemCount: cart.lines.reduce((n, l) => n + l.quantity, 0),
    subtotalCents: cart.lines.reduce((s, l) => s + lineTotalCents(l), 0),
  };
}

export const toCheckoutLines = (cart: Cart): CheckoutLine[] =>
  cart.lines.map((l) => ({
    productId: l.productId,
    quantity: l.quantity,
    optionIds: l.options.map((o) => o.optionId),
    ...(l.note ? { note: l.note } : {}),
  }));

/** ¿La elección cumple mínimo y máximo de cada grupo? Habilita el botón «Agregar». */
export function selectionComplete(
  groups: readonly { id: string; minSelect: number; maxSelect: number }[],
  selected: Readonly<Record<string, readonly string[]>>,
): boolean {
  return groups.every((g) => {
    const n = selected[g.id]?.length ?? 0;
    return n >= g.minSelect && n <= g.maxSelect;
  });
}

/** Tocar una opción: en grupos de «elige 1» reemplaza; en los demás alterna sin pasar el máximo. */
export function toggleOption(current: readonly string[], optionId: string, maxSelect: number): string[] {
  if (current.includes(optionId)) return current.filter((id) => id !== optionId);
  if (maxSelect === 1) return [optionId];
  return current.length < maxSelect ? [...current, optionId] : [...current];
}
