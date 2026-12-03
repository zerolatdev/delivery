import type { UnitOfWork } from "../../../../platform/db/index.js";
import { type AccountId, ok, type Result } from "../../../../shared-kernel/index.js";
import type { AddressId } from "../../domain/address.js";
import { AddressBook, type AddressNotFound } from "../../domain/address-book.js";
import type { AddressRepository } from "../../domain/ports/address.repository.js";

/** Idempotente: marcar la que ya es predeterminada no cambia nada. */
export class SetDefaultAddress {
  constructor(
    private readonly uow: UnitOfWork,
    private readonly addresses: AddressRepository,
  ) {}

  execute(accountId: AccountId, id: AddressId): Promise<Result<void, AddressNotFound>> {
    return this.uow.run(async () => {
      const book = AddressBook.of(accountId, await this.addresses.listLiveForUpdate(accountId));
      const changed = book.setDefault(id);
      if (!changed.ok) return changed;
      await this.addresses.save(changed.value);
      return ok(undefined);
    });
  }
}
