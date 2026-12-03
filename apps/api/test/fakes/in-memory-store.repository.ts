import type { StoreRepository } from "../../src/modules/catalog/domain/ports/store.repository.js";
import type { Store, StoreId } from "../../src/modules/catalog/domain/store.js";
import type { AccountId } from "../../src/shared-kernel/index.js";

/** Replica las restricciones de la tabla: un comercio por dueño; dueño y rubro inmutables. */
export class InMemoryStoreRepository implements StoreRepository {
  private readonly rows = new Map<StoreId, Store>();

  async findById(id: StoreId): Promise<Store | null> {
    return this.rows.get(id) ?? null;
  }

  async findByOwner(ownerAccountId: AccountId): Promise<Store | null> {
    return [...this.rows.values()].find((s) => s.ownerAccountId === ownerAccountId) ?? null;
  }

  async listActive(): Promise<Store[]> {
    return [...this.rows.values()]
      .filter((s) => s.status === "active")
      .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  }

  async save(store: Store): Promise<boolean> {
    const current = this.rows.get(store.id);
    if (current) {
      this.rows.set(store.id, { ...store, ownerAccountId: current.ownerAccountId, vertical: current.vertical });
      return true;
    }
    if (await this.findByOwner(store.ownerAccountId)) return false;
    this.rows.set(store.id, store);
    return true;
  }
}
