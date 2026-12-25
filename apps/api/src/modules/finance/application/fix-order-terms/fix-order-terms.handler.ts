import type { Money } from "../../../../shared-kernel/index.js";
import { createOrderTerms, type OrderTerms } from "../../domain/order-terms.js";
import type { CommissionRates } from "../../domain/ports/commission-rates.js";
import type { OrderTermsRepository } from "../../domain/ports/order-terms.repository.js";

export interface FixOrderTermsInput {
  readonly orderId: string;
  readonly storeId: string;
  readonly subtotal: Money;
  readonly deliveryFee: Money;
  readonly total: Money;
}

/**
 * Fija la comisión y el pago al comercio una sola vez por pedido. Todo asiento posterior usa estas
 * condiciones, así el repartidor ve en la app el mismo monto que se asienta.
 */
export class FixOrderTerms {
  constructor(
    private readonly terms: OrderTermsRepository,
    private readonly rates: CommissionRates,
    private readonly now: () => Date,
  ) {}

  async execute(input: FixOrderTermsInput): Promise<OrderTerms> {
    const { orderId, storeId, subtotal, deliveryFee, total } = input;
    const existing = await this.terms.find(orderId);
    if (existing) return existing;
    // Descuentos o tarifa de servicio necesitan su propia cuenta: hasta entonces, fallar en vez de asentar mal.
    if (!subtotal.add(deliveryFee).equals(total)) throw new Error(`El total del pedido ${orderId} no cuadra con comida más envío`);

    const commissionBps = await this.rates.bpsFor(storeId, this.now());
    await this.terms.insertIfAbsent(createOrderTerms({ orderId, storeId, subtotal, deliveryFee, commissionBps }));
    // Se relee: si otra llamada se adelantó, valen las suyas.
    const saved = await this.terms.find(orderId);
    if (!saved) throw new Error(`No se guardaron las condiciones del pedido ${orderId}`);
    return saved;
  }
}
