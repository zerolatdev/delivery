import type { Brand, GeoPoint, Result } from "../../../shared-kernel/index.js";
import { mapResult } from "../../../shared-kernel/index.js";
import type { DeliveryFeePolicy } from "./delivery-fee/delivery-fee-policy.js";
import { roadEstimateMeters } from "./distance.js";
import type { TooFar } from "./errors.js";

export type ServiceAreaId = Brand<string, "ServiceAreaId">;

/** Anillo exterior del polígono, cerrado (el último punto repite el primero). */
export type Boundary = readonly GeoPoint[];

export interface DeliveryQuote {
  readonly serviceAreaId: ServiceAreaId;
  readonly feeCents: number;
  readonly distanceMeters: number;
  readonly policyKind: string;
}

/** Zona atendida con su tarifa. La pertenencia de un punto la resuelve el repositorio (PostGIS). */
export class ServiceArea {
  constructor(
    readonly id: ServiceAreaId,
    readonly name: string,
    readonly feePolicy: DeliveryFeePolicy,
    /** Multiplica la línea recta para estimar el recorrido por calle (quebradas, cuestas). */
    readonly detourFactor = 1.35,
  ) {
    if (!(detourFactor >= 1)) throw new Error("detourFactor debe ser ≥ 1");
  }

  quote(pickup: GeoPoint, dropoff: GeoPoint): Result<DeliveryQuote, TooFar> {
    const distanceMeters = roadEstimateMeters(pickup, dropoff, this.detourFactor);
    return mapResult(this.feePolicy.quote(distanceMeters), (feeCents) => ({
      serviceAreaId: this.id,
      feeCents,
      distanceMeters,
      policyKind: this.feePolicy.kind,
    }));
  }
}

export interface ServiceAreaWithBoundary {
  readonly area: ServiceArea;
  readonly boundary: Boundary;
}
