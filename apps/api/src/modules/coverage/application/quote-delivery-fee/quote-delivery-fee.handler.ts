import { err, type GeoPoint, type Result } from "../../../../shared-kernel/index.js";
import { type CoverageError, outsideServiceArea } from "../../domain/errors.js";
import type { ServiceAreaRepository } from "../../domain/ports/service-area.repository.js";
import type { DeliveryQuote } from "../../domain/service-area.js";

/**
 * Cotiza el envío. Origen y destino deben estar en zona atendida; la tarifa y el factor
 * de desvío salen del área del destino.
 */
export class QuoteDeliveryFee {
  constructor(private readonly areas: ServiceAreaRepository) {}

  async execute(pickup: GeoPoint, dropoff: GeoPoint): Promise<Result<DeliveryQuote, CoverageError>> {
    const [dropoffArea, pickupArea] = await Promise.all([
      this.areas.findActiveCovering(dropoff),
      this.areas.findActiveCovering(pickup),
    ]);
    if (!dropoffArea || !pickupArea) return err(outsideServiceArea());
    return dropoffArea.quote(pickup, dropoff);
  }
}
