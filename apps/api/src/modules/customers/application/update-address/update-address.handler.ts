import { type AccountId, domainError, err, ok, type Result } from "../../../../shared-kernel/index.js";
import { type AddressError, type AddressFields, type AddressId, updateAddress } from "../../domain/address.js";
import type { AddressNotFound } from "../../domain/address-book.js";
import type { AddressRepository } from "../../domain/ports/address.repository.js";
import type { CoverageChecker } from "../../domain/ports/coverage-checker.js";
import type { AddressWithCoverage } from "../list-addresses/list-addresses.handler.js";

/** Cambios parciales. Una dirección de otra cuenta responde igual que una inexistente (evita BOLA). */
export class UpdateAddress {
  constructor(
    private readonly addresses: AddressRepository,
    private readonly coverage: CoverageChecker,
  ) {}

  async execute(
    accountId: AccountId,
    id: AddressId,
    changes: Partial<AddressFields>,
  ): Promise<Result<AddressWithCoverage, AddressError | AddressNotFound>> {
    const current = await this.addresses.findLive(accountId, id);
    if (!current) return err(domainError("not_found", "NOT_FOUND", "Dirección no encontrada"));
    const updated = await updateAddress(current, changes, this.coverage);
    if (!updated.ok) return updated;
    await this.addresses.save([updated.value]);
    const inServiceArea = await this.coverage.isInsideServiceArea(updated.value.location);
    return ok({ address: updated.value, inServiceArea });
  }
}
