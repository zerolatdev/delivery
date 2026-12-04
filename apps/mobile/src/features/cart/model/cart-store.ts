import { create } from "zustand";
import { type AddResult, addLine, type Cart, EMPTY_CART, type NewLine, setQuantity } from "./cart";

interface CartState {
  cart: Cart;
  add(store: { id: string; name: string }, line: NewLine): AddResult;
  /** Vacía y agrega: cuando el cliente confirma cambiar de comercio. */
  replaceWith(store: { id: string; name: string }, line: NewLine): void;
  setQuantity(key: string, quantity: number): void;
  clear(): void;
}

/** Estado de UI en memoria (no son datos del servidor). Se pierde al cerrar la app. */
export const useCartStore = create<CartState>((set, get) => ({
  cart: EMPTY_CART,
  add(store, line) {
    const result = addLine(get().cart, store, line);
    if ("cart" in result) set({ cart: result.cart });
    return result;
  },
  replaceWith(store, line) {
    const result = addLine(EMPTY_CART, store, line);
    if ("cart" in result) set({ cart: result.cart });
  },
  setQuantity: (key, quantity) => set({ cart: setQuantity(get().cart, key, quantity) }),
  clear: () => set({ cart: EMPTY_CART }),
}));
