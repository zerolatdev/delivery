import type { AddressDto } from "@delivery/shared";

/** La predeterminada primero; el resto en el orden del API (de la más antigua a la más reciente). */
export function displayOrder(addresses: readonly AddressDto[]): AddressDto[] {
  return [...addresses].sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
}
