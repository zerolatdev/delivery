import type { CheckoutIssue } from "@delivery/shared";
import { type DomainError, domainError, err, ok, type Result } from "../../../../shared-kernel/index.js";
import { createOrderLine, type OrderLine } from "../../domain/order-line.js";
import { type OrderPricing, priceOrder } from "../../domain/order-pricing.js";
import type { DeliveryAddress } from "../../domain/order.js";
import type { AddressProvider } from "../../domain/ports/address-provider.js";
import type { DeliveryFeeQuoter } from "../../domain/ports/delivery-fee-quoter.js";
import type { CheckoutLineRequest, MenuPricer, MenuPricing } from "../../domain/ports/menu-pricer.js";

export interface QuoteCheckoutCommand {
  readonly customerId: string;
  readonly storeId: string;
  readonly addressId: string;
  readonly lines: readonly CheckoutLineRequest[];
}

export interface CheckoutQuote {
  readonly store: MenuPricing["store"];
  readonly deliveryAddress: DeliveryAddress;
  readonly menuVersion: number;
  readonly lines: readonly OrderLine[];
  /** `null` si alguna línea es inválida o la dirección queda fuera de cobertura. */
  readonly pricing: OrderPricing | null;
  readonly issues: readonly CheckoutIssue[];
}

export type QuoteCheckoutError = DomainError<"NOT_FOUND">;

/** Cotiza sin crear el pedido; `place-order` la repite al confirmar para no cobrar un precio viejo. */
export class QuoteCheckout {
  constructor(
    private readonly menu: MenuPricer,
    private readonly addresses: AddressProvider,
    private readonly fees: DeliveryFeeQuoter,
  ) {}

  async execute(cmd: QuoteCheckoutCommand, now: Date): Promise<Result<CheckoutQuote, QuoteCheckoutError>> {
    const [address, menu] = await Promise.all([
      this.addresses.find(cmd.customerId, cmd.addressId),
      this.menu.price(cmd.storeId, cmd.lines, now),
    ]);
    if (!address) return err(domainError("not_found", "NOT_FOUND", "Dirección no encontrada"));
    if (!menu) return err(domainError("not_found", "NOT_FOUND", "Comercio no encontrado"));

    const issues: CheckoutIssue[] = [...menu.issues];
    if (!menu.store.isOpen) issues.push({ lineIndex: null, code: "STORE_CLOSED", message: "El comercio está cerrado ahora" });
    const fee = await this.fees.quote(menu.store.location, address.location);
    if (!fee) issues.push({ lineIndex: null, code: "OUTSIDE_SERVICE_AREA", message: "La dirección queda fuera de la zona de entrega" });

    const lines = menu.lines.map((input) => {
      const line = createOrderLine(input);
      // El contrato ya validó cantidad y nota; un error aquí es un bug.
      if (!line.ok) throw new Error(line.error.message);
      return line.value;
    });
    const pricing = fee && menu.issues.length === 0 ? priceOrder(lines, fee) : null;
    const minimum = menu.store.minimumOrder;
    if (pricing && minimum && pricing.subtotal.isLessThan(minimum)) {
      issues.push({ lineIndex: null, code: "BELOW_MINIMUM_ORDER", message: "No alcanza el pedido mínimo del comercio" });
    }
    return ok({ store: menu.store, deliveryAddress: address, menuVersion: menu.menuVersion, lines, pricing, issues });
  }
}
