import { type UnitOfWork, isUniqueViolation } from "../../../../platform/db/index.js";
import { type AccountId, type DomainError, domainError, err, ok, type Result } from "../../../../shared-kernel/index.js";
import { type Address, type AddressError, type AddressFields, type AddressId, validateAddressFields } from "../../domain/address.js";
import { AddressBook, type AddressLimitReached } from "../../domain/address-book.js";
import type { AddressRepository } from "../../domain/ports/address.repository.js";
import type { CoverageChecker } from "../../domain/ports/coverage-checker.js";
import { requestFingerprint } from "./request-fingerprint.js";

export interface CreateAddressDeps {
  readonly uow: UnitOfWork;
  readonly addresses: AddressRepository;
  readonly coverage: CoverageChecker;
  readonly newAddressId: () => AddressId;
  readonly now: () => Date;
}

export type IdempotencyKeyReused = DomainError<"IDEMPOTENCY_KEY_REUSED">;
export type CreateAddressError = AddressError | AddressLimitReached | IdempotencyKeyReused;

/** Misma clave y mismo cuerpo: la dirección ya creada. Misma clave con otro cuerpo: error del cliente. */
function replay(previous: { address: Address; fingerprint: string }, fingerprint: string): Result<Address, IdempotencyKeyReused> {
  if (previous.fingerprint === fingerprint) return ok(previous.address);
  return err(domainError("rule_violation", "IDEMPOTENCY_KEY_REUSED", "La Idempotency-Key ya se usó con otros datos"));
}

/**
 * Crea una dirección de forma idempotente: la misma Idempotency-Key de la misma cuenta con el mismo
 * cuerpo devuelve la dirección ya creada (aunque luego se haya borrado), sin volver a validar.
 */
export class CreateAddress {
  constructor(private readonly deps: CreateAddressDeps) {}

  async execute(accountId: AccountId, idempotencyKey: string, fields: AddressFields): Promise<Result<Address, CreateAddressError>> {
    const { addresses } = this.deps;
    const fingerprint = requestFingerprint(fields);
    const previous = await addresses.findByIdempotencyKey(accountId, idempotencyKey);
    if (previous) return replay(previous, fingerprint);

    const valid = await validateAddressFields(fields, this.deps.coverage);
    if (!valid.ok) return valid;

    try {
      return await this.deps.uow.run<Address, CreateAddressError>(async () => {
        const book = AddressBook.of(accountId, await addresses.listLiveForUpdate(accountId));
        const added = book.add(this.deps.newAddressId(), valid.value, this.deps.now());
        if (added.ok) await addresses.insert(added.value, { key: idempotencyKey, fingerprint });
        return added;
      });
    } catch (error) {
      // Dos reintentos simultáneos con la misma clave: el segundo devuelve lo que creó el primero.
      const winner = isUniqueViolation(error) ? await addresses.findByIdempotencyKey(accountId, idempotencyKey) : null;
      if (winner) return replay(winner, fingerprint);
      throw error;
    }
  }
}
