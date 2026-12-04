import type { GeoPoint } from "../../../../shared-kernel/index.js";

/** Tarifa de envío entre el comercio y el cliente (lo resuelve coverage). Puerto mínimo (I de SOLID). */
export interface DeliveryFeeQuoter {
  /** Centavos; `null` si el punto queda fuera de cobertura o demasiado lejos. */
  feeCents(pickup: GeoPoint, dropoff: GeoPoint): Promise<number | null>;
}

export const DELIVERY_FEE_QUOTER = Symbol("DELIVERY_FEE_QUOTER");
