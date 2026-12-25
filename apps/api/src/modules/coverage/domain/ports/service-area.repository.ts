import type { GeoPoint } from "../../../../shared-kernel/index.js";
import type { ServiceArea, ServiceAreaWithBoundary } from "../service-area.js";

export interface ServiceAreaRepository {
  /** Área activa que cubre el punto (borde incluido); si hay solapes, la de menor superficie. */
  findActiveCovering(point: GeoPoint): Promise<ServiceArea | null>;
  /** Lo mismo para varios puntos en una sola consulta; respeta el orden de entrada. */
  findActiveCoveringMany(points: readonly GeoPoint[]): Promise<(ServiceArea | null)[]>;
  /** Áreas activas con su polígono, para dibujarlas en el mapa. */
  listActive(): Promise<ServiceAreaWithBoundary[]>;
}

export const SERVICE_AREA_REPOSITORY = Symbol("SERVICE_AREA_REPOSITORY");
