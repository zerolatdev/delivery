import { Controller, Get } from "@nestjs/common";
import type { CourierCashResponse } from "@delivery/shared";
import { CurrentPrincipal, type Principal, RequireRoles } from "../../../../platform/auth/index.js";
import type { Money } from "../../../../shared-kernel/index.js";
import { GetCourierCash } from "../../application/get-courier-cash/get-courier-cash.handler.js";

const money = ({ cents, currency }: Money) => ({ cents, currency });

/** «Mi efectivo»: el repartidor solo ve lo suyo. */
@RequireRoles("courier")
@Controller("courier/me/cash")
export class CourierCashController {
  constructor(private readonly cash: GetCourierCash) {}

  @Get()
  async get(@CurrentPrincipal() principal: Principal): Promise<CourierCashResponse> {
    const { balance, limit, canAccept, movements } = await this.cash.execute(principal.accountId);
    return {
      side: balance.side,
      balance: money(balance.amount),
      limit: money(limit),
      canAccept,
      entries: movements.map((m) => ({
        id: m.entryId,
        kind: m.kind,
        orderId: m.orderId,
        effect: m.direction === "debit" ? "increases_debt" : "decreases_debt",
        amount: money(m.amount),
        occurredAt: m.occurredAt.toISOString(),
      })),
    };
  }
}
