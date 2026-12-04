import { type AccountId, err, ok, type Result } from "../../../../shared-kernel/index.js";
import type { StoreRepository } from "../../domain/ports/store.repository.js";
import { type Store, type StoreNotFound, storeNotFound } from "../../domain/store.js";

/** El comercio de la cuenta merchant; también lo usan los demás casos de uso del comercio. */
export class GetOwnStore {
  constructor(private readonly stores: StoreRepository) {}

  async execute(owner: AccountId): Promise<Result<Store, StoreNotFound>> {
    const store = await this.stores.findByOwner(owner);
    return store ? ok(store) : err(storeNotFound());
  }
}
