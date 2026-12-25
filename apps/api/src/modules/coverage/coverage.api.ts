import type { GeoPoint, Result } from "../../shared-kernel/index.js";
import type { CoverageError } from "./domain/errors.js";
import type { DeliveryQuote } from "./domain/service-area.js";

/** Fachada de coverage para otros módulos. */
export interface CoverageApi {
  /** Lo consume customers (direcciones) vía su puerto `CoverageChecker`. */
  isInsideServiceArea(point: GeoPoint): Promise<boolean>;
  /** Lo consume orders en el checkout; el pedido congela la tarifa cotizada. */
  quoteDeliveryFee(pickup: GeoPoint, dropoff: GeoPoint): Promise<Result<DeliveryQuote, CoverageError>>;
  /** Lo consume catalog en el listado: un resultado por origen, en el mismo orden y con una sola consulta. */
  quoteDeliveryFees(pickups: readonly GeoPoint[], dropoff: GeoPoint): Promise<Result<DeliveryQuote, CoverageError>[]>;
}

export const COVERAGE_API = Symbol("COVERAGE_API");
