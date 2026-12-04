import { asc, eq, sql } from "drizzle-orm";
import type { DbExecutor } from "../../../../platform/db/index.js";
import { type AccountId, Money } from "../../../../shared-kernel/index.js";
import type { StoreRepository } from "../../domain/ports/store.repository.js";
import type { Store, StoreId } from "../../domain/store.js";
import { WeeklySchedule } from "../../domain/weekly-schedule.js";
import { stores } from "./catalog.schema.js";

type Row = typeof stores.$inferSelect;

// Lo guardado ya pasó por el dominio: si no reconstruye, la fila está corrupta (bug, no error de negocio).
function toStore(row: Row): Store {
  const schedule = WeeklySchedule.create(row.schedule);
  const minimumOrder = row.minimumOrderCents === null ? null : Money.fromCents(row.minimumOrderCents);
  if (!schedule.ok || (minimumOrder && !minimumOrder.ok)) throw new Error(`Comercio ${row.id} con datos inválidos`);
  return {
    id: row.id as StoreId,
    ownerAccountId: row.ownerAccountId as AccountId,
    vertical: row.vertical,
    status: row.status,
    name: row.name,
    description: row.description,
    location: row.location,
    prepTimeMinutes: row.prepTimeMinutes,
    minimumOrder: minimumOrder && minimumOrder.value,
    schedule: schedule.value,
    pausedUntil: row.pausedUntil,
  };
}

const toRow = (store: Store) => ({
  status: store.status,
  name: store.name,
  description: store.description,
  location: store.location,
  prepTimeMinutes: store.prepTimeMinutes,
  minimumOrderCents: store.minimumOrder?.cents ?? null,
  schedule: [...store.schedule.slots],
  pausedUntil: store.pausedUntil,
});

export class DrizzleStoreRepository implements StoreRepository {
  constructor(private readonly executor: DbExecutor) {}

  async findById(id: StoreId): Promise<Store | null> {
    const [row] = await this.executor.get().select().from(stores).where(eq(stores.id, id));
    return row ? toStore(row) : null;
  }

  async findByOwner(ownerAccountId: AccountId): Promise<Store | null> {
    const [row] = await this.executor.get().select().from(stores).where(eq(stores.ownerAccountId, ownerAccountId));
    return row ? toStore(row) : null;
  }

  async listActive(): Promise<Store[]> {
    const rows = await this.executor.get().select().from(stores).where(eq(stores.status, "active")).orderBy(asc(stores.name), asc(stores.id));
    return rows.map(toStore);
  }

  async save(store: Store): Promise<boolean> {
    const db = this.executor.get();
    // El dueño y el rubro no cambian después de crear el comercio.
    const updated = await db
      .update(stores)
      .set({ ...toRow(store), updatedAt: sql`now()` })
      .where(eq(stores.id, store.id))
      .returning({ id: stores.id });
    if (updated.length > 0) return true;
    // Dos creaciones simultáneas de la misma cuenta: la segunda no inserta (índice único por dueño).
    const inserted = await db
      .insert(stores)
      .values({ id: store.id, ownerAccountId: store.ownerAccountId, vertical: store.vertical, ...toRow(store) })
      .onConflictDoNothing({ target: stores.ownerAccountId })
      .returning({ id: stores.id });
    return inserted.length > 0;
  }
}
