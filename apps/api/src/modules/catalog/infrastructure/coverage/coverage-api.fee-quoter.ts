import type { GeoPoint } from "../../../../shared-kernel/index.js";
import type { CoverageApi } from "../../../coverage/index.js";
import type { DeliveryFeeQuoter } from "../../domain/ports/delivery-fee-quoter.js";

/** Adaptador del puerto de catalog a la fachada de coverage. */
export class CoverageApiFeeQuoter implements DeliveryFeeQuoter {
  constructor(private readonly coverage: CoverageApi) {}

  async feeCents(pickup: GeoPoint, dropoff: GeoPoint): Promise<number | null> {
    const quote = await this.coverage.quoteDeliveryFee(pickup, dropoff);
    return quote.ok ? quote.value.feeCents : null;
  }
}
