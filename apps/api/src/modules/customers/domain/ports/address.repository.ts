import type { AccountId } from "../../../../shared-kernel/index.js";
import type { Address, AddressId } from "../address.js";

export interface AddressRepository {
  /** Direcciones no borradas de la cuenta, de la más antigua a la más reciente. */
  listLive(accountId: AccountId): Promise<Address[]>;
  /** Dirección viva de esa cuenta; `null` si no existe, está borrada o es de otra cuenta. */
  findLive(accountId: AccountId, id: AddressId): Promise<Address | null>;
  /** La dirección creada con esa clave por esa cuenta, aunque luego se haya borrado. */
  findByIdempotencyKey(accountId: AccountId, key: string): Promise<Address | null>;
  insert(address: Address, idempotencyKey: string): Promise<void>;
  /** Guarda cambios; aplica primero las que dejan de ser predeterminadas (índice único parcial). */
  save(changed: readonly Address[]): Promise<void>;
}

export const ADDRESS_REPOSITORY = Symbol("ADDRESS_REPOSITORY");
