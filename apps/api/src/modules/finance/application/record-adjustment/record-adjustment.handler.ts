import type { AdjustmentCause, RecordAdjustmentRequest } from "@delivery/shared";
import { type DomainError, domainError, err, type Money, type Result } from "../../../../shared-kernel/index.js";
import type { PlatformAccountKind } from "../../domain/account.js";
import type { CourierDirectory } from "../../domain/ports/courier-directory.js";
import type { CourierBalance, JournalRepository } from "../../domain/ports/journal.repository.js";
import type { CourierEntryRecorder, IdempotencyKeyReused } from "../record-courier-payment/courier-entry-recorder.js";

const COUNTERPART: Readonly<Record<AdjustmentCause, PlatformAccountKind>> = {
  payment_error: "platform_cash", // se anotó mal un pago
  unrecorded_pickup: "failed_delivery_loss", // pagó al local sin señal y el pedido ya estaba cancelado
  other: "manual_adjustments",
};

export type CourierNotFound = DomainError<"COURIER_NOT_FOUND">;

export interface RecordAdjustmentCommand {
  readonly adminId: string;
  readonly courierId: string;
  /** `credit`: a favor del repartidor; `debit`: aumenta lo que debe. */
  readonly direction: RecordAdjustmentRequest["direction"];
  readonly amount: Money;
  readonly cause: AdjustmentCause;
  readonly note: string;
  readonly key: string;
}

/** Corrige el saldo con un asiento nuevo: los existentes no se editan. No tiene el límite de los pagos. */
export class RecordAdjustment {
  constructor(
    private readonly recorder: CourierEntryRecorder,
    private readonly couriers: CourierDirectory,
    private readonly journal: JournalRepository,
  ) {}

  async execute(c: RecordAdjustmentCommand): Promise<Result<CourierBalance, IdempotencyKeyReused | CourierNotFound>> {
    if (!(await this.isKnownCourier(c.courierId))) {
      return err(domainError("not_found", "COURIER_NOT_FOUND", "No hay un repartidor con ese id"));
    }
    return this.recorder.record({
      kind: "adjustment",
      idempotencyKey: `adjustment:${c.courierId}:${c.key}`,
      courierId: c.courierId,
      direction: c.direction,
      counterpart: COUNTERPART[c.cause],
      amount: c.amount,
      note: c.note,
      createdBy: c.adminId,
    });
  }

  /** Con movimientos previos basta: una cuenta ya eliminada debe poder ajustarse. */
  private async isKnownCourier(courierId: string): Promise<boolean> {
    return (await this.journal.courierMovements(courierId, 1)).length > 0 || this.couriers.isCourier(courierId);
  }
}
