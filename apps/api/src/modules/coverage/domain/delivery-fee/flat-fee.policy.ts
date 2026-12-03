import { ok, type Result } from "../../../../shared-kernel/index.js";
import type { TooFar } from "../errors.js";
import { assertCents, type DeliveryFeePolicy } from "./delivery-fee-policy.js";

/** Misma tarifa para cualquier distancia dentro del área. */
export class FlatFeePolicy implements DeliveryFeePolicy {
  static readonly KIND = "flat";
  readonly kind = FlatFeePolicy.KIND;

  constructor(readonly feeCents: number) {
    assertCents(feeCents, "feeCents");
  }

  quote(): Result<number, TooFar> {
    return ok(this.feeCents);
  }
}
