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
    const [quote] = await this.executeMany([pickup], dropoff);
    return quote!;
  }

  /** Varios orígenes hacia un destino con una sola consulta; un resultado por origen, en el mismo orden. */
  async executeMany(pickups: readonly GeoPoint[], dropoff: GeoPoint): Promise<Result<DeliveryQuote, CoverageError>[]> {
    if (pickups.length === 0) return [];
    const [dropoffArea, ...pickupAreas] = await this.areas.findActiveCoveringMany([dropoff, ...pickups]);
    return pickups.map((pickup, i) =>
      dropoffArea && pickupAreas[i] ? dropoffArea.quote(pickup, dropoff) : err(outsideServiceArea()),
    );
  }
}
