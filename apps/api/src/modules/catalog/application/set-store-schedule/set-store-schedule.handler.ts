import { type AccountId, ok, type Result } from "../../../../shared-kernel/index.js";
import type { StoreRepository } from "../../domain/ports/store.repository.js";
import { setStoreSchedule, type Store, type StoreNotFound } from "../../domain/store.js";
import { type InvalidSchedule, type ScheduleSlot, WeeklySchedule } from "../../domain/weekly-schedule.js";
import type { GetOwnStore } from "../get-own-store/get-own-store.handler.js";

/** Reemplaza el horario completo. */
export class SetStoreSchedule {
  constructor(
    private readonly ownStore: GetOwnStore,
    private readonly stores: StoreRepository,
  ) {}

  async execute(owner: AccountId, slots: readonly ScheduleSlot[]): Promise<Result<Store, StoreNotFound | InvalidSchedule>> {
    const store = await this.ownStore.execute(owner);
    if (!store.ok) return store;
    const schedule = WeeklySchedule.create(slots);
    if (!schedule.ok) return schedule;
    const next = setStoreSchedule(store.value, schedule.value);
    await this.stores.save(next);
    return ok(next);
  }
}
