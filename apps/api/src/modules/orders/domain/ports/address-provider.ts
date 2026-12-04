import type { DeliveryAddress } from "../order.js";

/** Puerto hacia customers: la dirección viva del cliente, para copiarla en el pedido. */
export interface AddressProvider {
  find(customerId: string, addressId: string): Promise<DeliveryAddress | null>;
}

export const ADDRESS_PROVIDER = Symbol("ADDRESS_PROVIDER");
