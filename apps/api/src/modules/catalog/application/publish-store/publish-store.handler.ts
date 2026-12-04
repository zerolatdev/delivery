import { type AccountId, ok, type Result } from "../../../../shared-kernel/index.js";
import type { StoreRepository } from "../../domain/ports/store.repository.js";
import { publishStore, type Store, type StoreNotFound, type StoreNotPublishable, type StoreSuspended } from "../../domain/store.js";
import type { GetOwnStore } from "../get-own-store/get-own-store.handler.js";

/** Lo hace visible para clientes. Idempotente. */
export class PublishStore {
  constructor(
    private readonly ownStore: GetOwnStore,
    private readonly stores: StoreRepository,
  ) {}

  async execute(owner: AccountId): Promise<Result<Store, StoreNotFound | StoreNotPublishable | StoreSuspended>> {
    const store = await this.ownStore.execute(owner);
    if (!store.ok) return store;
    const next = publishStore(store.value);
    if (!next.ok) return next;
    await this.stores.save(next.value);
    return ok(next.value);
  }
}
