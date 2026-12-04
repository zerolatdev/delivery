import { Money } from "../../../shared-kernel/index.js";
import type { OrderLine } from "./order-line.js";

/** Desglose del cobro. `serviceFee` y `discount` quedan en 0 en el MVP (reservados para comisión y promociones). */
export interface OrderPricing {
  readonly subtotal: Money;
  readonly deliveryFee: Money;
  readonly serviceFee: Money;
  readonly discount: Money;
  readonly total: Money;
}

/**
 * La tarifa de envío llega cotizada (coverage la calcula por distancia). Cuando exista `discount`,
 * `total = subtotal + fees − discount` con piso en 0; hoy `Money` no resta porque no hay descuentos.
 */
export function priceOrder(lines: readonly OrderLine[], deliveryFee: Money): OrderPricing {
  const subtotal = Money.sum(lines.map((l) => l.lineTotal));
  return {
    subtotal,
    deliveryFee,
    serviceFee: Money.ZERO,
    discount: Money.ZERO,
    total: subtotal.add(deliveryFee),
  };
}
