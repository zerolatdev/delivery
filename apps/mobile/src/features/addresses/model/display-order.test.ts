import type { AddressDto } from "@delivery/shared";
import { describe, expect, it } from "vitest";
import { displayOrder } from "./display-order";

const address = (id: string, isDefault = false): AddressDto => ({
  id,
  label: id,
  location: { lat: -4.8686, lng: -79.1325 },
  reference: "Frente al parque",
  street: null,
  neighborhood: null,
  isDefault,
  inServiceArea: true,
});

describe("displayOrder", () => {
  it("pone la predeterminada primero y conserva el orden del resto", () => {
    const ordered = displayOrder([address("a"), address("b"), address("c", true), address("d")]);
    expect(ordered.map((a) => a.id)).toEqual(["c", "a", "b", "d"]);
  });

  it("no modifica la lista original", () => {
    const original = [address("a"), address("b", true)];
    displayOrder(original);
    expect(original.map((a) => a.id)).toEqual(["a", "b"]);
  });
});
