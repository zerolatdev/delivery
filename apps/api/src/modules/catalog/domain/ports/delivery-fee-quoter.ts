import type { GeoPoint } from "../../../../shared-kernel/index.js";

/** Tarifas de envío entre varios comercios y el cliente (lo resuelve coverage). Puerto mínimo (I de SOLID). */
export interface DeliveryFeeQuoter {
  /** Centavos por origen, en el mismo orden; `null` si queda fuera de cobertura o demasiado lejos. */
  feesCents(pickups: readonly GeoPoint[], dropoff: GeoPoint): Promise<(number | null)[]>;
}

export const DELIVERY_FEE_QUOTER = Symbol("DELIVERY_FEE_QUOTER");
