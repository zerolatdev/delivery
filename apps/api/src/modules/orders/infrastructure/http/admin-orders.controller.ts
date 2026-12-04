import { Body, Controller, Headers, HttpCode, Param, Post } from "@nestjs/common";
import { type AdminCancelOrderRequest, adminCancelOrderRequestSchema, IDEMPOTENCY_KEY_HEADER, type OrderResponse } from "@delivery/shared";
import { CurrentPrincipal, type Principal, RequireRoles } from "../../../../platform/auth/index.js";
import { unwrapOrThrow, ZodBody } from "../../../../platform/http/index.js";
import { CancelOrder } from "../../application/cancel-order/cancel-order.handler.js";
import { GetOrder } from "../../application/get-order/get-order.handler.js";
import { idempotencyKey } from "./idempotency-key.js";
import { toOrderDto } from "./order.presenter.js";

/** Soporte: cancelar un pedido ya aceptado (con motivo y nota obligatoria). */
@RequireRoles("admin")
@Controller("admin/orders")
export class AdminOrdersController {
  constructor(
    private readonly cancelOrder: CancelOrder,
    private readonly getOrder: GetOrder,
  ) {}

  @Post(":id/cancel")
  @HttpCode(200)
  async cancel(
    @CurrentPrincipal() principal: Principal,
    @Param("id") id: string,
    @Headers(IDEMPOTENCY_KEY_HEADER.toLowerCase()) key: string | undefined,
    @Body(new ZodBody(adminCancelOrderRequestSchema)) body: AdminCancelOrderRequest,
  ): Promise<OrderResponse> {
    const order = unwrapOrThrow(await this.cancelOrder.byAdmin(principal.accountId, id, body, idempotencyKey(key, false)));
    const { timeline } = unwrapOrThrow(await this.getOrder.execute(order.state.id, () => true));
    return { order: toOrderDto(order, timeline, "admin") };
  }
}
