import type { Result } from "../../../../shared-kernel/index.js";
import type { TooFar } from "../errors.js";

/**
 * Strategy de tarifa de envío. Una tarifa nueva (por zona, nocturna…) es una clase nueva más
 * su entrada en el codec de persistencia; nunca un `if (kind === …)` disperso.
 */
export interface DeliveryFeePolicy {
  /** Se guarda con los parámetros en `service_areas.fee_policy`. */
  readonly kind: string;
  /** Tarifa en centavos de USD para una distancia por calle. */
  quote(distanceMeters: number): Result<number, TooFar>;
}

export function assertCents(value: number, what: string): void {
  if (!Number.isInteger(value) || value < 0) throw new Error(`${what} debe ser un entero de centavos ≥ 0`);
}
