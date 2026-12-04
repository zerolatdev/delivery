import { type AccountId, ok, type Result } from "../../../../shared-kernel/index.js";
import type { StoreRepository } from "../../domain/ports/store.repository.js";
import { type InvalidStore, pauseStore, resumeStore, type Store, type StoreNotFound } from "../../domain/store.js";
import type { GetOwnStore } from "../get-own-store/get-own-store.handler.js";

/** Pausa temporal («cocina saturada») y su reanudación; ambas idempotentes. */
export class PauseStore {
  constructor(
    private readonly ownStore: GetOwnStore,
    private readonly stores: StoreRepository,
    private readonly now: () => Date,
  ) {}

  async pause(owner: AccountId, minutes: number): Promise<Result<Store, StoreNotFound | InvalidStore>> {
    const store = await this.ownStore.execute(owner);
    if (!store.ok) return store;
    const next = pauseStore(store.value, this.now(), minutes);
    if (!next.ok) return next;
    await this.stores.save(next.value);
    return ok(next.value);
  }

  async resume(owner: AccountId): Promise<Result<Store, StoreNotFound>> {
    const store = await this.ownStore.execute(owner);
    if (!store.ok) return store;
    const next = resumeStore(store.value);
    await this.stores.save(next);
    return ok(next);
  }
}
