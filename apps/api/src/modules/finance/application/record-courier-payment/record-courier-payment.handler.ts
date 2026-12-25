import type { RecordCourierPaymentRequest } from "@delivery/shared";
import { type DomainError, domainError, type Money, type Result } from "../../../../shared-kernel/index.js";
import type { CourierBalance } from "../../domain/ports/journal.repository.js";
import type { CourierEntryRecorder, IdempotencyKeyReused } from "./courier-entry-recorder.js";

export type PaymentExceedsBalance = DomainError<"PAYMENT_EXCEEDS_BALANCE">;

export interface RecordCourierPaymentCommand {
  readonly adminId: string;
  readonly courierId: string;
  /** `received`: el repartidor entregó efectivo; `paid_out`: la plataforma le pagó. */
  readonly direction: RecordCourierPaymentRequest["direction"];
  readonly amount: Money;
  readonly note: string | null;
  readonly key: string;
}

/** Efectivo que cambia de manos entre un repartidor y la plataforma. Nunca supera el saldo pendiente. */
export class RecordCourierPayment {
  constructor(private readonly recorder: CourierEntryRecorder) {}

  execute(c: RecordCourierPaymentCommand): Promise<Result<CourierBalance, PaymentExceedsBalance | IdempotencyKeyReused>> {
    const received = c.direction === "received";
    const payableSide = received ? "owes" : "in_favor";
    return this.recorder.record<PaymentExceedsBalance>({
      kind: "courier_payment",
      idempotencyKey: `courier-payment:${c.courierId}:${c.key}`,
      courierId: c.courierId,
      direction: received ? "credit" : "debit",
      counterpart: "platform_cash",
      amount: c.amount,
      note: c.note,
      createdBy: c.adminId,
      check: (balance) =>
        balance.side === payableSide && !balance.amount.isLessThan(c.amount)
          ? null
          : domainError("conflict", "PAYMENT_EXCEEDS_BALANCE", "El monto supera el saldo pendiente del repartidor"),
    });
  }
}
