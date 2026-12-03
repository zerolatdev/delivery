import { and, asc, eq, isNull, sql } from "drizzle-orm";
import type { DbExecutor } from "../../../../platform/db/index.js";
import type { AccountId } from "../../../../shared-kernel/index.js";
import type { Address, AddressId } from "../../domain/address.js";
import type { AddressRepository, IdempotencyRecord } from "../../domain/ports/address.repository.js";
import { addresses } from "./customers.schema.js";

type Row = typeof addresses.$inferSelect;

const toAddress = (row: Row): Address => ({
  id: row.id as AddressId,
  accountId: row.accountId as AccountId,
  label: row.label,
  location: row.location,
  reference: row.reference,
  street: row.street,
  neighborhood: row.neighborhood,
  isDefault: row.isDefault,
  createdAt: row.createdAt,
  deletedAt: row.deletedAt,
});

const live = (accountId: AccountId) => and(eq(addresses.accountId, accountId), isNull(addresses.deletedAt));

export class DrizzleAddressRepository implements AddressRepository {
  constructor(private readonly executor: DbExecutor) {}

  async listLive(accountId: AccountId): Promise<Address[]> {
    const rows = await this.executor.get().select().from(addresses).where(live(accountId)).orderBy(asc(addresses.createdAt), asc(addresses.id));
    return rows.map(toAddress);
  }

  async listLiveForUpdate(accountId: AccountId): Promise<Address[]> {
    // Bloqueo de transacción por cuenta: también serializa la primera dirección, cuando aún no hay filas que bloquear.
    await this.executor.requireTx().execute(sql`select pg_advisory_xact_lock(hashtextextended(${`customers.addresses:${accountId}`}, 0))`);
    return this.listLive(accountId);
  }

  async findLive(accountId: AccountId, id: AddressId): Promise<Address | null> {
    const [row] = await this.executor.get().select().from(addresses).where(and(live(accountId), eq(addresses.id, id)));
    return row ? toAddress(row) : null;
  }

  async findByIdempotencyKey(accountId: AccountId, key: string): Promise<{ address: Address; fingerprint: string } | null> {
    const [row] = await this.executor
      .get()
      .select()
      .from(addresses)
      .where(and(eq(addresses.accountId, accountId), eq(addresses.idempotencyKey, key)));
    return row ? { address: toAddress(row), fingerprint: row.idempotencyFingerprint } : null;
  }

  async insert(address: Address, idempotency: IdempotencyRecord): Promise<void> {
    await this.executor
      .get()
      .insert(addresses)
      .values({ ...address, idempotencyKey: idempotency.key, idempotencyFingerprint: idempotency.fingerprint });
  }

  async save(changed: readonly Address[]): Promise<void> {
    // Primero las que dejan de ser predeterminadas: el índice único parcial se valida fila a fila.
    const ordered = [...changed].sort((a, b) => Number(a.isDefault) - Number(b.isDefault));
    for (const { id, accountId, createdAt: _, ...fields } of ordered) {
      await this.executor
        .get()
        .update(addresses)
        .set({ ...fields, updatedAt: sql`now()` })
        .where(and(eq(addresses.id, id), eq(addresses.accountId, accountId)));
    }
  }
}
