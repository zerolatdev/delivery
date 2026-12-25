import { Body, Controller, Get, Headers, HttpCode, Param, Post, Query } from "@nestjs/common";
import {
  type AdminCancelOrderRequest,
  adminCancelOrderRequestSchema,
  IDEMPOTENCY_KEY_HEADER,
  type OrderListQuery,
  orderListQuerySchema,
  type OrderListResponse,
  type OrderResponse,
  type ResolveFailureRequest,
  resolveFailureRequestSchema,
} from "@delivery/shared";
import { CurrentPrincipal, type Principal, RequireRoles } from "../../../../platform/auth/index.js";
import { idempotencyKey, unwrapOrThrow, ZodBody } from "../../../../platform/http/index.js";
import { CancelOrder } from "../../application/cancel-order/cancel-order.handler.js";
import { GetOrder } from "../../application/get-order/get-order.handler.js";
import { ListOrders } from "../../application/list-orders/list-orders.handler.js";
import { ResolveFailure } from "../../application/resolve-failure/resolve-failure.handler.js";
import { toOrderDto, toOrderListResponse } from "./order.presenter.js";

/** Soporte: consultar pedidos, cancelar un pedido ya aceptado o cerrar una entrega fallida (con nota obligatoria). */
@RequireRoles("admin")
@Controller("admin/orders")
export class AdminOrdersController {
  constructor(
    private readonly cancelOrder: CancelOrder,
    private readonly resolveFailure: ResolveFailure,
    private readonly getOrder: GetOrder,
    private readonly listOrders: ListOrders,
  ) {}

  /** `?status=DELIVERY_FAILED` da las entregas fallidas que esperan una resolución. */
  @Get()
  async list(@Query(new ZodBody(orderListQuerySchema)) query: OrderListQuery): Promise<OrderListResponse> {
    return toOrderListResponse(unwrapOrThrow(await this.listOrders.execute({ ...query, by: "any" })));
  }

  /** Con el motivo del fallo y las notas internas en la línea de tiempo. */
  @Get(":id")
  detail(@Param("id") id: string): Promise<OrderResponse> {
    return this.respond(id);
  }

  @Post(":id/cancel")
  @HttpCode(200)
  async cancel(
    @CurrentPrincipal() principal: Principal,
    @Param("id") id: string,
    @Headers(IDEMPOTENCY_KEY_HEADER.toLowerCase()) key: string | undefined,
    @Body(new ZodBody(adminCancelOrderRequestSchema)) body: AdminCancelOrderRequest,
  ): Promise<OrderResponse> {
    return this.respond(unwrapOrThrow(await this.cancelOrder.byAdmin(principal.accountId, id, body, idempotencyKey(key, false))).state.id);
  }

  @Post(":id/resolve-failure")
  @HttpCode(200)
  async resolve(
    @CurrentPrincipal() principal: Principal,
    @Param("id") id: string,
    @Headers(IDEMPOTENCY_KEY_HEADER.toLowerCase()) key: string | undefined,
    @Body(new ZodBody(resolveFailureRequestSchema)) body: ResolveFailureRequest,
  ): Promise<OrderResponse> {
    return this.respond(unwrapOrThrow(await this.resolveFailure.execute(principal.accountId, id, body, idempotencyKey(key, false))).state.id);
  }

  private async respond(id: string): Promise<OrderResponse> {
    const { order, timeline } = unwrapOrThrow(await this.getOrder.execute(id, () => true));
    return { order: toOrderDto(order, timeline, "admin") };
  }
}
