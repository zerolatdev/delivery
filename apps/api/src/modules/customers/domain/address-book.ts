import { type AccountId, type DomainError, domainError, err, ok, type Result } from "../../../shared-kernel/index.js";
import type { Address, AddressFields, AddressId } from "./address.js";

/** Pendiente de confirmar con negocio (propuesta del diseño 02). */
export const MAX_ADDRESSES_PER_ACCOUNT = 10;

export type AddressNotFound = DomainError<"NOT_FOUND">;
export type AddressLimitReached = DomainError<"ADDRESS_LIMIT_REACHED">;

const notFound = (): AddressNotFound => domainError("not_found", "NOT_FOUND", "Dirección no encontrada");

/**
 * Direcciones vivas de una cuenta. Garantiza: una sola predeterminada, la primera lo es,
 * un máximo por cuenta y, al borrar la predeterminada, pasa a serlo la más reciente.
 * Cada operación devuelve las direcciones que cambiaron, para persistirlas en una transacción.
 */
export class AddressBook {
  private constructor(
    readonly accountId: AccountId,
    private readonly items: Address[],
  ) {}

  static of(accountId: AccountId, live: readonly Address[]): AddressBook {
    if (live.some((a) => a.accountId !== accountId || a.deletedAt !== null)) throw new Error("Solo direcciones vivas de la cuenta");
    return new AddressBook(accountId, [...live]);
  }

  get all(): readonly Address[] {
    return this.items;
  }

  find(id: AddressId): Address | undefined {
    return this.items.find((a) => a.id === id);
  }

  add(id: AddressId, fields: AddressFields, now: Date): Result<Address, AddressLimitReached> {
    if (this.items.length >= MAX_ADDRESSES_PER_ACCOUNT) {
      return err(domainError("rule_violation", "ADDRESS_LIMIT_REACHED", `Máximo ${MAX_ADDRESSES_PER_ACCOUNT} direcciones`));
    }
    const address: Address = {
      id,
      accountId: this.accountId,
      label: fields.label,
      location: fields.location,
      reference: fields.reference,
      street: fields.street ?? null,
      neighborhood: fields.neighborhood ?? null,
      isDefault: this.items.length === 0,
      createdAt: now,
      deletedAt: null,
    };
    this.items.push(address);
    return ok(address);
  }

  /** Idempotente: marcar la que ya es predeterminada no cambia nada. */
  setDefault(id: AddressId): Result<Address[], AddressNotFound> {
    return this.find(id) ? ok(this.markDefault(id)) : err(notFound());
  }

  private markDefault(id: AddressId): Address[] {
    const changed: Address[] = [];
    this.items.forEach((a, i) => {
      const isDefault = a.id === id;
      if (a.isDefault !== isDefault) {
        this.items[i] = { ...a, isDefault };
        changed.push(this.items[i] as Address);
      }
    });
    return changed;
  }

  remove(id: AddressId, now: Date): Result<Address[], AddressNotFound> {
    const index = this.items.findIndex((a) => a.id === id);
    const removed = this.items[index];
    if (!removed) return err(notFound());
    this.items.splice(index, 1);
    const changed: Address[] = [{ ...removed, isDefault: false, deletedAt: now }];
    if (removed.isDefault) {
      const newest = this.items.reduce<Address | undefined>((m, a) => (!m || a.createdAt > m.createdAt ? a : m), undefined);
      if (newest) changed.push(...this.markDefault(newest.id));
    }
    return ok(changed);
  }
}
