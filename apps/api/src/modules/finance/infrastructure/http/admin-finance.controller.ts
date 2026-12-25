import { Body, Controller, Get, Headers, HttpCode, Param, ParseUUIDPipe, Post } from "@nestjs/common";
import {
  type CourierBalanceResponse,
  type CourierBalancesResponse,
  IDEMPOTENCY_KEY_HEADER,
  type RecordAdjustmentRequest,
  recordAdjustmentRequestSchema,
  type RecordCourierPaymentRequest,
  recordCourierPaymentRequestSchema,
} from "@delivery/shared";
import { CurrentPrincipal, type Principal, RequireRoles } from "../../../../platform/auth/index.js";
import { idempotencyKey, unwrapOrThrow, ZodBody } from "../../../../platform/http/index.js";
import { Money } from "../../../../shared-kernel/index.js";
import { ListCourierBalances } from "../../application/list-courier-balances/list-courier-balances.handler.js";
import { RecordAdjustment } from "../../application/record-adjustment/record-adjustment.handler.js";
import { RecordCourierPayment } from "../../application/record-courier-payment/record-courier-payment.handler.js";
import type { CourierBalance } from "../../domain/ports/journal.repository.js";

const toBalance = ({ side, amount }: CourierBalance): CourierBalanceResponse => ({
  side,
  balance: { cents: amount.cents, currency: amount.currency },
});

/** Administración: quién debe cuánto y registro del efectivo entregado o pagado. */
@RequireRoles("admin")
@Controller("admin/finance")
export class AdminFinanceController {
  constructor(
    private readonly balances: ListCourierBalances,
    private readonly payments: RecordCourierPayment,
    private readonly adjustments: RecordAdjustment,
  ) {}

  @Get("courier-balances")
  async list(): Promise<CourierBalancesResponse> {
    return { couriers: (await this.balances.execute()).map((c) => ({ courierId: c.courierId, ...toBalance(c) })) };
  }

  @Post("couriers/:id/payments")
  @HttpCode(200)
  async pay(
    @CurrentPrincipal() principal: Principal,
    @Param("id", ParseUUIDPipe) courierId: string,
    @Headers(IDEMPOTENCY_KEY_HEADER.toLowerCase()) key: string | undefined,
    @Body(new ZodBody(recordCourierPaymentRequestSchema)) body: RecordCourierPaymentRequest,
  ): Promise<CourierBalanceResponse> {
    const result = await this.payments.execute({
      adminId: principal.accountId,
      courierId: courierId.toLowerCase(),
      direction: body.direction,
      amount: unwrapOrThrow(Money.fromCents(body.amount.cents)),
      note: body.note ?? null,
      key: idempotencyKey(key, true),
    });
    return toBalance(unwrapOrThrow(result));
  }

  @Post("couriers/:id/adjustments")
  @HttpCode(200)
  async adjust(
    @CurrentPrincipal() principal: Principal,
    @Param("id", ParseUUIDPipe) courierId: string,
    @Headers(IDEMPOTENCY_KEY_HEADER.toLowerCase()) key: string | undefined,
    @Body(new ZodBody(recordAdjustmentRequestSchema)) body: RecordAdjustmentRequest,
  ): Promise<CourierBalanceResponse> {
    const result = await this.adjustments.execute({
      adminId: principal.accountId,
      courierId: courierId.toLowerCase(),
      direction: body.direction,
      amount: unwrapOrThrow(Money.fromCents(body.amount.cents)),
      cause: body.cause,
      note: body.note,
      key: idempotencyKey(key, true),
    });
    return toBalance(unwrapOrThrow(result));
  }
}
