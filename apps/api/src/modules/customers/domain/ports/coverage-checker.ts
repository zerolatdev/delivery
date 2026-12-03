import type { GeoPoint } from "../../../../shared-kernel/index.js";

/** Lo mínimo que customers necesita de coverage (regla I de SOLID). */
export interface CoverageChecker {
  isInsideServiceArea(point: GeoPoint): Promise<boolean>;
}

export const COVERAGE_CHECKER = Symbol("COVERAGE_CHECKER");
