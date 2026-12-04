import { type AccountId, ok, type Result } from "../../../../shared-kernel/index.js";
import type { StoreRepository } from "../../domain/ports/store.repository.js";
import { createStore, type InvalidStore, type Store, type StoreId, type StoreProfile, updateStoreProfile } from "../../domain/store.js";
import { WeeklySchedule } from "../../domain/weekly-schedule.js";

/** Crea el comercio de la cuenta (en borrador, rubro restaurante) o actualiza su perfil. Idempotente. */
export class UpsertStore {
  constructor(
    private readonly stores: StoreRepository,
    private readonly newStoreId: () => StoreId,
  ) {}

  async execute(owner: AccountId, profile: StoreProfile): Promise<Result<Store, InvalidStore>> {
    const current = await this.stores.findByOwner(owner);
    const next = current
      ? updateStoreProfile(current, profile)
      : createStore({ id: this.newStoreId(), ownerAccountId: owner, vertical: "restaurant", profile, schedule: WeeklySchedule.EMPTY });
    if (!next.ok) return next;
    // `false` = otra request de la misma cuenta lo creó primero: se reintenta como actualización.
    if (!(await this.stores.save(next.value))) return this.execute(owner, profile);
    return ok(next.value);
  }
}
