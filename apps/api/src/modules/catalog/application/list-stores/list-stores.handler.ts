import type { GeoPoint } from "../../../../shared-kernel/index.js";
import type { DeliveryFeeQuoter } from "../../domain/ports/delivery-fee-quoter.js";
import type { StoreRepository } from "../../domain/ports/store.repository.js";
import { type Store, storeAvailability } from "../../domain/store.js";

export interface ListedStore {
  readonly store: Store;
  /** `null`: el cliente queda fuera de cobertura para este comercio. */
  readonly deliveryFeeCents: number | null;
}

/** Comercios publicados con la tarifa de envío al punto del cliente; primero los abiertos. */
export class ListStores {
  constructor(
    private readonly stores: StoreRepository,
    private readonly fees: DeliveryFeeQuoter,
    private readonly now: () => Date,
  ) {}

  async execute(customerPoint: GeoPoint): Promise<ListedStore[]> {
    const stores = await this.stores.listActive();
    // Pocos comercios en Zumba: una cotización por comercio basta. Revisar si pasan de ~50.
    const listed = await Promise.all(
      stores.map(async (store) => ({ store, deliveryFeeCents: await this.fees.feeCents(store.location, customerPoint) })),
    );
    const now = this.now();
    const open = (s: Store) => (storeAvailability(s, now).isOpen ? 0 : 1);
    return listed.sort((a, b) => open(a.store) - open(b.store));
  }
}
