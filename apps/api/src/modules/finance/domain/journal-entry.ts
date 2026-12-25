import { type DomainError, domainError, err, Money, ok, type Result } from "../../../shared-kernel/index.js";
import type { AccountRef } from "./account.js";

export interface JournalLine {
  readonly account: AccountRef;
  readonly direction: "debit" | "credit";
  /** Siempre mayor que cero: el sentido lo da `direction`. */
  readonly amount: Money;
}

export type JournalKind = "order_picked_up" | "order_delivered" | "delivery_failed" | "courier_payment" | "adjustment";

export interface JournalEntryState {
  readonly id: string;
  readonly kind: JournalKind;
  /** Una por hecho de origen (p. ej. `delivered:<orderId>`): repetir el hecho no duplica dinero. */
  readonly idempotencyKey: string;
  readonly orderId: string | null;
  readonly note: string | null;
  /** Administrador que lo registró; `null` si nace de un evento. */
  readonly createdBy: string | null;
  readonly occurredAt: Date;
  readonly lines: readonly JournalLine[];
}

export type UnbalancedEntry = DomainError<"UNBALANCED_ENTRY">;

const unbalanced = (message: string) => err(domainError("rule_violation", "UNBALANCED_ENTRY", message));
const total = (lines: readonly JournalLine[], direction: JournalLine["direction"]) =>
  Money.sum(lines.filter((l) => l.direction === direction).map((l) => l.amount));

/** Asiento de doble entrada. No se edita: un error se corrige con otro asiento. */
export class JournalEntry {
  private constructor(readonly state: JournalEntryState) {}

  static create(input: JournalEntryState): Result<JournalEntry, UnbalancedEntry> {
    const lines = [...input.lines];
    if (lines.length < 2) return unbalanced("Un asiento lleva al menos dos líneas");
    if (lines.some((l) => l.amount.isZero())) return unbalanced("Las líneas de un asiento son mayores que cero");
    if (!total(lines, "debit").equals(total(lines, "credit"))) return unbalanced("Débitos y créditos no cuadran");
    return ok(new JournalEntry({ ...input, lines }));
  }
}
