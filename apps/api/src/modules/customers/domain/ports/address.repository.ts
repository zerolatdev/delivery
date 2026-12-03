import type { AccountId } from "../../../../shared-kernel/index.js";
import type { Address, AddressId } from "../address.js";

/** Idempotency-Key del POST y huella del cuerpo, para detectar una clave reusada con otros datos. */
export interface IdempotencyRecord {
  readonly key: string;
  readonly fingerprint: string;
}

export interface AddressRepository {
  /** Direcciones no borradas de la cuenta, de la más antigua a la más reciente. */
  listLive(accountId: AccountId): Promise<Address[]>;
  /**
   * Igual que `listLive`, pero bloquea las direcciones de la cuenta hasta el fin de la transacción
   * (exige una): así dos requests simultáneos no saltan el límite ni la regla de una predeterminada.
   */
  listLiveForUpdate(accountId: AccountId): Promise<Address[]>;
  /** Dirección viva de esa cuenta; `null` si no existe, está borrada o es de otra cuenta. */
  findLive(accountId: AccountId, id: AddressId): Promise<Address | null>;
  /** La dirección creada con esa clave por esa cuenta (aunque luego se haya borrado) y la huella del request. */
  findByIdempotencyKey(accountId: AccountId, key: string): Promise<{ address: Address; fingerprint: string } | null>;
  insert(address: Address, idempotency: IdempotencyRecord): Promise<void>;
  /** Guarda cambios; aplica primero las que dejan de ser predeterminadas (índice único parcial). */
  save(changed: readonly Address[]): Promise<void>;
}

export const ADDRESS_REPOSITORY = Symbol("ADDRESS_REPOSITORY");
