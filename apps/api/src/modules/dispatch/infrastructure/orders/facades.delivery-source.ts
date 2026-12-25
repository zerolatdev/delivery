import type { CatalogApi } from "../../../catalog/index.js";
import type { FinanceApi } from "../../../finance/index.js";
import type { OrdersApi } from "../../../orders/index.js";
import type { OpenDeliveryInput } from "../../domain/delivery.js";
import type { DeliverySource } from "../../domain/ports/delivery-source.js";

export class FacadesDeliverySource implements DeliverySource {
  constructor(
    private readonly orders: OrdersApi,
    private readonly catalog: CatalogApi,
    private readonly finance: FinanceApi,
  ) {}

  async forOrder(orderId: string): Promise<Omit<OpenDeliveryInput, "id"> | "not_awaiting_pickup" | null> {
    const order = await this.orders.deliveryDetails(orderId);
    if (!order) return null;
    if (!order.awaitingPickup) return "not_awaiting_pickup";
    const pickup = await this.catalog.storeLocation(order.storeId);
    if (!pickup) return null;
    const { storeId, subtotal, deliveryFee, cashToCollect: total } = order;
    const { merchantPayout } = await this.finance.fixOrderTerms({ orderId: order.orderId, storeId, subtotal, deliveryFee, total });
    return {
      orderId: order.orderId,
      customerId: order.customerId,
      merchantName: order.storeName,
      pickup,
      dropoff: order.dropoff,
      cashToCollect: order.cashToCollect,
      merchantPayout,
    };
  }
}
