import type { Money } from "../../../../shared-kernel/index.js";
import type { JournalEntry } from "../journal-entry.js";

/** `owes`: el repartidor debe a la plataforma; `in_favor`: la plataforma le debe a él. */
export interface CourierBalance {
  readonly side: "owes" | "in_favor" | "settled";
  readonly amount: Money;
}

export interface JournalRepository {
  /** Exige transacción. `duplicate` si ya hay un asiento con esa clave: no escribe nada. */
  append(entry: JournalEntry): Promise<"inserted" | "duplicate">;
  /** Calculado con los asientos: no hay saldo guardado que se pueda editar. */
  courierBalance(courierId: string): Promise<CourierBalance>;
}

export const JOURNAL_REPOSITORY = Symbol("JOURNAL_REPOSITORY");
