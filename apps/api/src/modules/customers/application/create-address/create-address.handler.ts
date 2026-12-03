import { type UnitOfWork, isUniqueViolation } from "../../../../platform/db/index.js";
import { type AccountId, ok, type Result } from "../../../../shared-kernel/index.js";
import { type Address, type AddressError, type AddressFields, type AddressId, validateAddressFields } from "../../domain/address.js";
import { AddressBook, type AddressLimitReached } from "../../domain/address-book.js";
import type { AddressRepository } from "../../domain/ports/address.repository.js";
import type { CoverageChecker } from "../../domain/ports/coverage-checker.js";

export interface CreateAddressDeps {
  readonly uow: UnitOfWork;
  readonly addresses: AddressRepository;
  readonly coverage: CoverageChecker;
  readonly newAddressId: () => AddressId;
  readonly now: () => Date;
}

export type CreateAddressError = AddressError | AddressLimitReached;

/**
 * Crea una dirección de forma idempotente: la misma Idempotency-Key de la misma cuenta devuelve
 * la dirección ya creada (aunque luego se haya borrado), sin volver a validar.
 */
export class CreateAddress {
  constructor(private readonly deps: CreateAddressDeps) {}

  async execute(accountId: AccountId, idempotencyKey: string, fields: AddressFields): Promise<Result<Address, CreateAddressError>> {
    const { addresses } = this.deps;
    const previous = await addresses.findByIdempotencyKey(accountId, idempotencyKey);
    if (previous) return ok(previous);

    const valid = await validateAddressFields(fields, this.deps.coverage);
    if (!valid.ok) return valid;

    try {
      return await this.deps.uow.run<Address, CreateAddressError>(async () => {
        const book = AddressBook.of(accountId, await addresses.listLiveForUpdate(accountId));
        const added = book.add(this.deps.newAddressId(), valid.value, this.deps.now());
        if (added.ok) await addresses.insert(added.value, idempotencyKey);
        return added;
      });
    } catch (error) {
      // Dos reintentos simultáneos con la misma clave: el segundo devuelve lo que creó el primero.
      const winner = isUniqueViolation(error) ? await addresses.findByIdempotencyKey(accountId, idempotencyKey) : null;
      if (winner) return ok(winner);
      throw error;
    }
  }
}
