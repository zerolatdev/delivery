import type { UnitOfWork } from "../../../../platform/db/index.js";
import { type DomainError, domainError, err, type Money, ok, type Result } from "../../../../shared-kernel/index.js";
import { courierAccount, platformAccount, type PlatformAccountKind } from "../../domain/account.js";
import { JournalEntry, type JournalKind, type JournalLine } from "../../domain/journal-entry.js";
import type { CourierBalance, JournalRepository } from "../../domain/ports/journal.repository.js";

export interface CourierEntryInput<E extends DomainError> {
  readonly kind: JournalKind;
  readonly idempotencyKey: string;
  readonly courierId: string;
  /** Sentido en la cuenta del repartidor: `debit` aumenta lo que debe. */
  readonly direction: JournalLine["direction"];
  readonly counterpart: PlatformAccountKind;
  readonly amount: Money;
  readonly note: string | null;
  readonly createdBy: string;
  /** Regla sobre el saldo, evaluada con la cuenta bloqueada; `null` = permitido. */
  readonly check?: (balance: CourierBalance) => E | null;
}

export type IdempotencyKeyReused = DomainError<"IDEMPOTENCY_KEY_REUSED">;

/** Registra a mano un movimiento del repartidor, una vez por clave, y devuelve el saldo resultante. */
export class CourierEntryRecorder {
  constructor(
    private readonly uow: UnitOfWork,
    private readonly journal: JournalRepository,
    private readonly newId: () => string,
    private readonly now: () => Date,
  ) {}

  record<E extends DomainError = never>(input: CourierEntryInput<E>): Promise<Result<CourierBalance, E | IdempotencyKeyReused>> {
    const { kind, idempotencyKey, courierId, direction, counterpart, amount, note, createdBy } = input;
    return this.uow.run(async (): Promise<Result<CourierBalance, E | IdempotencyKeyReused>> => {
      // Dos registros a la vez para el mismo repartidor van uno detrás del otro.
      await this.journal.lockCourier(courierId);
      const previous = await this.journal.findCourierLine(idempotencyKey);
      if (previous) {
        return previous.direction === direction && previous.amount.equals(amount)
          ? ok(await this.journal.courierBalance(courierId))
          : err(domainError("rule_violation", "IDEMPOTENCY_KEY_REUSED", "La Idempotency-Key ya se usó con otro movimiento"));
      }
      const rejected = input.check?.(await this.journal.courierBalance(courierId));
      if (rejected) return err(rejected);

      const entry = JournalEntry.create({
        id: this.newId(),
        kind,
        idempotencyKey,
        orderId: null,
        note,
        createdBy,
        occurredAt: this.now(),
        lines: [
          { account: courierAccount(courierId), direction, amount },
          { account: platformAccount(counterpart), direction: direction === "debit" ? "credit" : "debit", amount },
        ],
      });
      // El contrato exige un monto mayor que cero: si no cuadra es un bug.
      if (!entry.ok) throw new Error(entry.error.message);
      await this.journal.append(entry.value);
      return ok(await this.journal.courierBalance(courierId));
    });
  }
}
