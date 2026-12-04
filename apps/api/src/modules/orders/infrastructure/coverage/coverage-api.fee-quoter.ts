import { type GeoPoint, Money } from "../../../../shared-kernel/index.js";
import type { CoverageApi } from "../../../coverage/index.js";
import type { DeliveryFeeQuoter } from "../../domain/ports/delivery-fee-quoter.js";

/** Adaptador del puerto de orders a la fachada de coverage. */
export class CoverageApiFeeQuoter implements DeliveryFeeQuoter {
  constructor(private readonly coverage: CoverageApi) {}

  async quote(pickup: GeoPoint, dropoff: GeoPoint): Promise<Money | null> {
    const quote = await this.coverage.quoteDeliveryFee(pickup, dropoff);
    if (!quote.ok) return null;
    const fee = Money.fromCents(quote.value.feeCents);
    if (!fee.ok) throw new Error(`Tarifa inválida desde coverage: ${quote.value.feeCents}`);
    return fee.value;
  }
}
