import { describe, expect, it } from "vitest";
import { createAddressRequestSchema, updateAddressRequestSchema } from "./addresses";

const valid = { label: "Casa", location: { lat: -4.8686, lng: -79.1325 }, reference: "Frente al parque, casa verde" };

describe("createAddressRequestSchema", () => {
  it("acepta una dirección con pin y referencia; calle y barrio son opcionales", () => {
    expect(createAddressRequestSchema.parse(valid)).toEqual(valid);
  });
  it.each([
    ["referencia corta", { reference: "  ab  " }],
    ["etiqueta vacía", { label: " " }],
    ["etiqueta larga", { label: "x".repeat(31) }],
    ["pin fuera de rango", { location: { lat: -91, lng: 0 } }],
  ])("rechaza %s", (_, change) => {
    expect(createAddressRequestSchema.safeParse({ ...valid, ...change }).success).toBe(false);
  });
});

describe("updateAddressRequestSchema", () => {
  it("acepta cambios parciales y null para borrar opcionales", () => {
    expect(updateAddressRequestSchema.parse({ street: null })).toEqual({ street: null });
  });
  it("rechaza un cuerpo sin cambios", () => {
    expect(updateAddressRequestSchema.safeParse({}).success).toBe(false);
  });
});
