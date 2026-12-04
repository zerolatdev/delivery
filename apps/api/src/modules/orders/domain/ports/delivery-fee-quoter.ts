import type { GeoPoint, Money } from "../../../../shared-kernel/index.js";

/** Puerto hacia coverage: tarifa comercio → cliente; `null` si queda fuera de cobertura o demasiado lejos. */
export interface DeliveryFeeQuoter {
  quote(pickup: GeoPoint, dropoff: GeoPoint): Promise<Money | null>;
}

export const DELIVERY_FEE_QUOTER = Symbol("ORDERS_DELIVERY_FEE_QUOTER");
