import type { CreateAddressRequest, ServiceAreasResponse } from "@delivery/shared";

/** Parque central de Zumba: el mapa abre aquí si no hay ubicación. */
export const ZUMBA_CENTER = { lat: -4.8686, lng: -79.1325 } as const;

export interface AddressFormValues {
  label: string;
  reference: string;
  street: string;
  neighborhood: string;
  location: { lat: number; lng: number };
}

export type AddressFormErrors = Partial<Record<"label" | "reference", "required" | "tooShort">>;

/** Misma regla que el servidor, para avisar antes de enviar. */
export function validateAddressForm(values: AddressFormValues): AddressFormErrors {
  const errors: AddressFormErrors = {};
  if (values.label.trim() === "") errors.label = "required";
  const reference = values.reference.trim();
  if (reference === "") errors.reference = "required";
  else if (reference.length < 5) errors.reference = "tooShort";
  return errors;
}

/** Cuerpo del POST: textos recortados y opcionales vacíos omitidos. */
export function toCreateRequest(values: AddressFormValues): CreateAddressRequest {
  const optional = (v: string) => (v.trim() === "" ? undefined : v.trim());
  return {
    label: values.label.trim(),
    reference: values.reference.trim(),
    street: optional(values.street),
    neighborhood: optional(values.neighborhood),
    // 6 decimales ≈ 10 cm: de sobra para un pin y evita mandar ruido del mapa.
    location: { lat: round6(values.location.lat), lng: round6(values.location.lng) },
  };
}

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

/** GeoJSON (longitud primero) → anillos para el mapa. */
export function toMapAreas(areas: ServiceAreasResponse["areas"]) {
  return areas.map((area) => ({
    id: area.id,
    ring: (area.boundary.coordinates[0] ?? []).map(([lng, lat]) => ({ lat, lng })),
  }));
}
