import type { CustomersApi } from "../../../customers/index.js";
import type { DeliveryAddress } from "../../domain/order.js";
import type { AddressProvider } from "../../domain/ports/address-provider.js";

/** Adaptador del puerto de orders a la fachada de customers. */
export class CustomersApiAddressProvider implements AddressProvider {
  constructor(private readonly customers: CustomersApi) {}

  find(customerId: string, addressId: string): Promise<DeliveryAddress | null> {
    return this.customers.findAddress(customerId, addressId);
  }
}
