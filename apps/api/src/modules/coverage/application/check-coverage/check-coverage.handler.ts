import type { GeoPoint } from "../../../../shared-kernel/index.js";
import type { ServiceAreaRepository } from "../../domain/ports/service-area.repository.js";

/** ¿Algún área activa cubre el punto? (borde incluido). */
export class CheckCoverage {
  constructor(private readonly areas: ServiceAreaRepository) {}

  async execute(point: GeoPoint): Promise<boolean> {
    return (await this.areas.findActiveCovering(point)) !== null;
  }
}
