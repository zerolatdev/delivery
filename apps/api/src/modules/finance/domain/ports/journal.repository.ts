import type { Money } from "../../../../shared-kernel/index.js";
import type { JournalEntry, JournalKind, JournalLine } from "../journal-entry.js";

/** `owes`: el repartidor debe a la plataforma; `in_favor`: la plataforma le debe a él. */
export interface CourierBalance {
  readonly side: "owes" | "in_favor" | "settled";
  readonly amount: Money;
}

/** Una línea de la cuenta del repartidor: en débito aumenta lo que debe. */
export interface CourierMovement {
  readonly entryId: string;
  readonly kind: JournalKind;
  readonly orderId: string | null;
  readonly direction: JournalLine["direction"];
  readonly amount: Money;
  readonly occurredAt: Date;
}

export interface JournalRepository {
  /** Exige transacción. `duplicate` si ya hay un asiento con esa clave: no escribe nada. */
  append(entry: JournalEntry): Promise<"inserted" | "duplicate">;
  /** Calculado con los asientos: no hay saldo guardado que se pueda editar. */
  courierBalance(courierId: string): Promise<CourierBalance>;
  /** El más reciente primero. */
  courierMovements(courierId: string, limit: number): Promise<CourierMovement[]>;
  /** Repartidor del asiento con esa clave; `null` si no existe. */
  courierOfEntry(idempotencyKey: string): Promise<string | null>;
}

export const JOURNAL_REPOSITORY = Symbol("JOURNAL_REPOSITORY");
