import type { Address, AddressId } from "../../src/modules/customers/domain/address.js";
import type { AddressRepository, IdempotencyRecord } from "../../src/modules/customers/domain/ports/address.repository.js";
import type { AccountId } from "../../src/shared-kernel/index.js";

/** Replica las restricciones de la tabla: id único, clave única por cuenta y una sola predeterminada viva. */
export class InMemoryAddressRepository implements AddressRepository {
  private readonly rows = new Map<AddressId, Address & { idempotency: IdempotencyRecord }>();

  async listLive(accountId: AccountId): Promise<Address[]> {
    return [...this.rows.values()]
      .filter((a) => a.accountId === accountId && a.deletedAt === null)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id))
      .map(strip);
  }

  /** Un solo hilo: no hay carreras que serializar. */
  listLiveForUpdate(accountId: AccountId): Promise<Address[]> {
    return this.listLive(accountId);
  }

  async findLive(accountId: AccountId, id: AddressId): Promise<Address | null> {
    const row = this.rows.get(id);
    return row && row.accountId === accountId && row.deletedAt === null ? strip(row) : null;
  }

  async findByIdempotencyKey(accountId: AccountId, key: string): Promise<{ address: Address; fingerprint: string } | null> {
    const row = [...this.rows.values()].find((a) => a.accountId === accountId && a.idempotency.key === key);
    return row ? { address: strip(row), fingerprint: row.idempotency.fingerprint } : null;
  }

  async insert(address: Address, idempotency: IdempotencyRecord): Promise<void> {
    if (this.rows.has(address.id)) throw new Error("id duplicado");
    if (await this.findByIdempotencyKey(address.accountId, idempotency.key)) throw new Error("idempotency_key duplicada");
    this.assertOneDefault([...this.rows.values(), address]);
    this.rows.set(address.id, { ...address, idempotency });
  }

  async save(changed: readonly Address[]): Promise<void> {
    const next = new Map(this.rows);
    for (const address of changed) {
      const row = next.get(address.id);
      if (row && row.accountId === address.accountId) next.set(address.id, { ...address, idempotency: row.idempotency });
    }
    this.assertOneDefault([...next.values()]);
    changed.forEach((a) => {
      const row = next.get(a.id);
      if (row) this.rows.set(a.id, row);
    });
  }

  private assertOneDefault(all: Address[]): void {
    const defaults = all.filter((a) => a.isDefault && a.deletedAt === null).map((a) => a.accountId);
    if (new Set(defaults).size !== defaults.length) throw new Error("addresses_one_default_uq");
  }
}

function strip(row: Address & { idempotency?: IdempotencyRecord }): Address {
  const { idempotency: _, ...address } = row;
  return address;
}
