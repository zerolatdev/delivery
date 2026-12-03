import type { UnitOfWork } from "../../../../platform/db/index.js";
import { type AccountId, ok, type Result } from "../../../../shared-kernel/index.js";
import type { AddressId } from "../../domain/address.js";
import { AddressBook } from "../../domain/address-book.js";
import type { AddressRepository } from "../../domain/ports/address.repository.js";

/**
 * Borrado lógico; si era la predeterminada, pasa a serlo la más reciente.
 * Idempotente: una dirección ya borrada, inexistente o de otra cuenta da el mismo resultado,
 * así un reintento no falla y no se revela si el id existe.
 */
export class DeleteAddress {
  constructor(
    private readonly uow: UnitOfWork,
    private readonly addresses: AddressRepository,
    private readonly now: () => Date,
  ) {}

  execute(accountId: AccountId, id: AddressId): Promise<Result<void, never>> {
    return this.uow.run(async () => {
      const book = AddressBook.of(accountId, await this.addresses.listLiveForUpdate(accountId));
      const changed = book.remove(id, this.now());
      if (changed.ok) await this.addresses.save(changed.value);
      return ok(undefined);
    });
  }
}
