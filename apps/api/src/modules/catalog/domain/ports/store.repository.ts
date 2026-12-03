import type { AccountId } from "../../../../shared-kernel/index.js";
import type { Store, StoreId } from "../store.js";

export interface StoreRepository {
  findById(id: StoreId): Promise<Store | null>;
  /** El comercio de esa cuenta merchant (uno por cuenta en el MVP). */
  findByOwner(ownerAccountId: AccountId): Promise<Store | null>;
  /** Comercios publicados, para el listado público. */
  listActive(): Promise<Store[]>;
  /** Inserta o actualiza. Si la cuenta ya tiene otro comercio devuelve `false` (carrera de dos creaciones). */
  save(store: Store): Promise<boolean>;
}

export const STORE_REPOSITORY = Symbol("STORE_REPOSITORY");
