import { describe, expect, it } from "vitest";
import { type AddressFormValues, toCreateRequest, toMapAreas, validateAddressForm, ZUMBA_CENTER } from "./address-form";

const values: AddressFormValues = {
  label: " Casa ",
  reference: " Frente al parque ",
  street: "  ",
  neighborhood: " Centro ",
  location: { lat: -4.86861234567, lng: -79.13251234567 },
};

describe("validateAddressForm", () => {
  it("acepta un formulario completo", () => {
    expect(validateAddressForm(values)).toEqual({});
  });
  it("exige etiqueta y una referencia de al menos 5 letras", () => {
    expect(validateAddressForm({ ...values, label: " ", reference: "casa" })).toEqual({ label: "required", reference: "tooShort" });
    expect(validateAddressForm({ ...values, reference: "  " }).reference).toBe("required");
  });
});

describe("toCreateRequest", () => {
  it("recorta textos, omite opcionales vacíos y redondea el pin a 6 decimales", () => {
    expect(toCreateRequest(values)).toEqual({
      label: "Casa",
      reference: "Frente al parque",
      street: undefined,
      neighborhood: "Centro",
      location: { lat: -4.868612, lng: -79.132512 },
    });
  });
});

describe("toMapAreas", () => {
  it("convierte GeoJSON (longitud primero) a lat/lng", () => {
    const ring: [number, number][] = [
      [ZUMBA_CENTER.lng, ZUMBA_CENTER.lat],
      [-79.12, -4.86],
      [-79.13, -4.85],
      [ZUMBA_CENTER.lng, ZUMBA_CENTER.lat],
    ];
    const [area] = toMapAreas([{ id: "a", name: "Zumba", boundary: { type: "Polygon", coordinates: [ring] } }]);
    expect(area?.ring[1]).toEqual({ lat: -4.86, lng: -79.12 });
  });
});
