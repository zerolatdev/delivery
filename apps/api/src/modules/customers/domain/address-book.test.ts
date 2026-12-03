import { describe, expect, it } from "vitest";
import { type AccountId, GeoPoint } from "../../../shared-kernel/index.js";
import type { AddressFields, AddressId } from "./address.js";
import { AddressBook, MAX_ADDRESSES_PER_ACCOUNT } from "./address-book.js";

const accountId = "0195f0a0-0000-7000-8000-0000000000c1" as AccountId;
const location = (() => {
  const r = GeoPoint.create(-4.8686, -79.1325);
  if (!r.ok) throw new Error("punto inválido");
  return r.value;
})();
const fields: AddressFields = { label: "Casa", location, reference: "Frente al parque" };
const id = (n: number) => `0195f0a0-0000-7000-8000-${String(n).padStart(12, "0")}` as AddressId;
const day = (n: number) => new Date(Date.UTC(2026, 11, n));

/** Libro con `n` direcciones creadas en días consecutivos; la primera queda predeterminada. */
function bookWith(n: number): AddressBook {
  const book = AddressBook.of(accountId, []);
  for (let i = 1; i <= n; i++) book.add(id(i), fields, day(i));
  return book;
}
const defaults = (book: AddressBook) => book.all.filter((a) => a.isDefault).map((a) => a.id);

describe("AddressBook", () => {
  it("la primera dirección queda predeterminada y las siguientes no", () => {
    const book = bookWith(2);
    expect(defaults(book)).toEqual([id(1)]);
  });

  it(`no admite más de ${MAX_ADDRESSES_PER_ACCOUNT} direcciones`, () => {
    const result = bookWith(MAX_ADDRESSES_PER_ACCOUNT).add(id(99), fields, day(20));
    expect(!result.ok && result.error.code).toBe("ADDRESS_LIMIT_REACHED");
  });

  it("setDefault deja una sola predeterminada y devuelve solo lo que cambió", () => {
    const book = bookWith(3);
    const result = book.setDefault(id(3));
    expect(result.ok && result.value.map((a) => [a.id, a.isDefault])).toEqual([
      [id(1), false],
      [id(3), true],
    ]);
    expect(defaults(book)).toEqual([id(3)]);
  });

  it("setDefault sobre la que ya lo es no cambia nada", () => {
    expect(bookWith(2).setDefault(id(1))).toEqual({ ok: true, value: [] });
  });

  it("borrar la predeterminada pasa la marca a la más reciente", () => {
    const book = bookWith(3);
    const result = book.remove(id(1), day(10));
    expect(result.ok && result.value.map((a) => [a.id, a.isDefault, a.deletedAt])).toEqual([
      [id(1), false, day(10)],
      [id(3), true, null],
    ]);
    expect(defaults(book)).toEqual([id(3)]);
  });

  it("borrar la última deja el libro vacío", () => {
    const book = bookWith(1);
    expect(book.remove(id(1), day(10)).ok).toBe(true);
    expect(book.all).toEqual([]);
  });

  it.each(["setDefault", "remove"] as const)("%s con un id ajeno devuelve NOT_FOUND", (op) => {
    const result = op === "setDefault" ? bookWith(1).setDefault(id(42)) : bookWith(1).remove(id(42), day(10));
    expect(!result.ok && result.error.code).toBe("NOT_FOUND");
  });
});
