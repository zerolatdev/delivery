import { Controller, Get, Param } from "@nestjs/common";
import type { OrderPayoutResponse } from "@delivery/shared";
import { CurrentPrincipal, type Principal, RequireRoles } from "../../../../platform/auth/index.js";
import type { Money } from "../../../../shared-kernel/index.js";
import { GetOrderPayout } from "../../application/get-order-payout/get-order-payout.handler.js";

const money = ({ cents, currency }: Money) => ({ cents, currency });

@RequireRoles("merchant")
@Controller("merchant/orders")
export class MerchantPayoutController {
  constructor(private readonly payout: GetOrderPayout) {}

  @Get(":id/payout")
  async get(@CurrentPrincipal() principal: Principal, @Param("id") orderId: string): Promise<OrderPayoutResponse> {
    const terms = await this.payout.execute(principal.accountId, orderId);
    return {
      payout: terms && { subtotal: money(terms.subtotal), commission: money(terms.commission), amount: money(terms.merchantPayout) },
    };
  }
}
