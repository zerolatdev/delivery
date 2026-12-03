import type { AccountId } from "../../../../shared-kernel/index.js";
import type { Address } from "../../domain/address.js";
import type { AddressRepository } from "../../domain/ports/address.repository.js";
import type { CoverageChecker } from "../../domain/ports/coverage-checker.js";

export interface AddressWithCoverage {
  readonly address: Address;
  /** Las áreas pueden cambiar: una dirección guardada no se borra, se marca fuera de cobertura. */
  readonly inServiceArea: boolean;
}

export class ListAddresses {
  constructor(
    private readonly addresses: AddressRepository,
    private readonly coverage: CoverageChecker,
  ) {}

  async execute(accountId: AccountId): Promise<AddressWithCoverage[]> {
    const live = await this.addresses.listLive(accountId);
    // Pocas por cuenta (máximo 10): una consulta por dirección es aceptable.
    return Promise.all(
      live.map(async (address) => ({ address, inServiceArea: await this.coverage.isInsideServiceArea(address.location) })),
    );
  }
}
