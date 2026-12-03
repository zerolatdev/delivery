import type { CoverageApi } from "../../../coverage/index.js";
import type { GeoPoint } from "../../../../shared-kernel/index.js";
import type { CoverageChecker } from "../../domain/ports/coverage-checker.js";

/** Adaptador del puerto de customers a la fachada de coverage. */
export class CoverageApiChecker implements CoverageChecker {
  constructor(private readonly coverage: CoverageApi) {}

  isInsideServiceArea(point: GeoPoint): Promise<boolean> {
    return this.coverage.isInsideServiceArea(point);
  }
}
