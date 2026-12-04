import type { GeoPoint } from "../../shared-kernel/index.js";

/** Dirección tal como la necesita orders para congelarla en el pedido. */
export interface DeliveryAddressView {
  readonly label: string;
  readonly location: GeoPoint;
  readonly reference: string;
  readonly street: string | null;
  readonly neighborhood: string | null;
}

/** Fachada de customers para otros módulos. */
export interface CustomersApi {
  /** Dirección viva de la cuenta; `null` si no existe, está borrada o es de otra cuenta. */
  findAddress(accountId: string, addressId: string): Promise<DeliveryAddressView | null>;
}

export const CUSTOMERS_API = Symbol("CUSTOMERS_API");
