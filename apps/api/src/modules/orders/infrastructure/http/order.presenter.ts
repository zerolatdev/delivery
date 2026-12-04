import type { MoneyDto, OrderPricingDto, PricedLineDto } from "@delivery/shared";
import type { Money } from "../../../../shared-kernel/index.js";
import type { OrderLine } from "../../domain/order-line.js";
import type { OrderPricing } from "../../domain/order-pricing.js";

export const toMoneyDto = (money: Money): MoneyDto => ({ cents: money.cents, currency: money.currency });

export const toPricedLineDto = (line: OrderLine): PricedLineDto => ({
  productId: line.productId,
  name: line.name,
  unitPrice: toMoneyDto(line.unitPrice),
  options: line.options.map((o) => ({ optionId: o.optionId, name: o.name, priceDelta: toMoneyDto(o.priceDelta) })),
  quantity: line.quantity,
  lineTotal: toMoneyDto(line.lineTotal),
  note: line.note,
});

export const toPricingDto = (p: OrderPricing): OrderPricingDto => ({
  subtotal: toMoneyDto(p.subtotal),
  deliveryFee: toMoneyDto(p.deliveryFee),
  serviceFee: toMoneyDto(p.serviceFee),
  discount: toMoneyDto(p.discount),
  total: toMoneyDto(p.total),
});
