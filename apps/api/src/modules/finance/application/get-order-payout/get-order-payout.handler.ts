import { z } from "zod";
import type { OrderTerms } from "../../domain/order-terms.js";
import type { MerchantStoreLookup } from "../../domain/ports/merchant-store-lookup.js";
import type { OrderTermsRepository } from "../../domain/ports/order-terms.repository.js";

/** Lo que el comercio recibe del repartidor por un pedido suyo. */
export class GetOrderPayout {
  constructor(
    private readonly stores: MerchantStoreLookup,
    private readonly terms: OrderTermsRepository,
  ) {}

  /** `null` si el pedido es de otro comercio, no existe o aún no tiene condiciones: no se distingue cuál. */
  async execute(merchantId: string, orderId: string): Promise<OrderTerms | null> {
    if (!z.uuid().safeParse(orderId).success) return null;
    const terms = await this.terms.find(orderId.toLowerCase());
    if (!terms) return null;
    return terms.storeId === (await this.stores.storeIdOf(merchantId)) ? terms : null;
  }
}
