import { err, ok, type Result } from "../../../../shared-kernel/index.js";
import { type TooFar, tooFar } from "../errors.js";
import { assertCents, type DeliveryFeePolicy } from "./delivery-fee-policy.js";

export interface DistanceBand {
  /** Límite superior inclusivo del tramo. */
  readonly upToMeters: number;
  readonly feeCents: number;
}

/**
 * Tarifa por tramos de distancia. Más allá del último tramo devuelve `TOO_FAR`.
 * `roundUpToCents` sube la tarifa al múltiplo siguiente (p. ej. 25 = USD 0,25).
 */
export class DistanceBandsPolicy implements DeliveryFeePolicy {
  static readonly KIND = "distance_bands";
  readonly kind = DistanceBandsPolicy.KIND;

  constructor(
    readonly bands: readonly DistanceBand[],
    readonly roundUpToCents = 1,
  ) {
    if (bands.length === 0) throw new Error("Se necesita al menos un tramo");
    bands.forEach((band, i) => {
      assertCents(band.feeCents, "feeCents");
      const previous = bands[i - 1];
      if (!(band.upToMeters > (previous?.upToMeters ?? 0))) throw new Error("Los tramos deben ser crecientes y > 0");
    });
    if (!Number.isInteger(roundUpToCents) || roundUpToCents < 1) throw new Error("roundUpToCents debe ser un entero ≥ 1");
  }

  quote(distanceMeters: number): Result<number, TooFar> {
    const band = this.bands.find((b) => distanceMeters <= b.upToMeters);
    if (!band) return err(tooFar());
    return ok(Math.ceil(band.feeCents / this.roundUpToCents) * this.roundUpToCents);
  }
}
