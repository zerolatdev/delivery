import { Body, Controller, Get, Headers, Param, Post, Query, Res } from "@nestjs/common";
import {
  IDEMPOTENCY_KEY_HEADER,
  type OrderListQuery,
  orderListQuerySchema,
  type OrderListResponse,
  type OrderResponse,
  type PlaceOrderRequest,
  placeOrderRequestSchema,
} from "@delivery/shared";
import type { Response } from "express";
import { CurrentPrincipal, type Principal, RequireRoles } from "../../../../platform/auth/index.js";
import { unwrapOrThrow, ZodBody } from "../../../../platform/http/index.js";
import { GetOrder } from "../../application/get-order/get-order.handler.js";
import { ListOrders } from "../../application/list-orders/list-orders.handler.js";
import { PlaceOrder } from "../../application/place-order/place-order.handler.js";
import { idempotencyKey } from "./idempotency-key.js";
import { toOrderDto, toOrderListResponse } from "./order.presenter.js";

@RequireRoles("customer")
@Controller("orders")
export class OrdersController {
  constructor(
    private readonly placeOrder: PlaceOrder,
    private readonly getOrder: GetOrder,
  ) {}

  /** 201 al crear; 200 con el mismo pedido si es un reintento con la misma Idempotency-Key y cuerpo. */
  @Post()
  async place(
    @CurrentPrincipal() principal: Principal,
    @Headers(IDEMPOTENCY_KEY_HEADER.toLowerCase()) key: string | undefined,
    @Body(new ZodBody(placeOrderRequestSchema)) body: PlaceOrderRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<OrderResponse> {
    const { order, created } = unwrapOrThrow(await this.placeOrder.execute(principal.accountId, idempotencyKey(key, true), body, new Date()));
    res.status(created ? 201 : 200);
    const { timeline } = unwrapOrThrow(await this.getOrder.execute(order.state.id, () => true));
    return { order: toOrderDto(order, timeline, "customer") };
  }

  @Get(":id")
  async get(@CurrentPrincipal() principal: Principal, @Param("id") id: string): Promise<OrderResponse> {
    const { order, timeline } = unwrapOrThrow(await this.getOrder.execute(id, (o) => o.state.customerId === principal.accountId));
    return { order: toOrderDto(order, timeline, "customer") };
  }
}

/** Historial del cliente, más recientes primero. */
@RequireRoles("customer")
@Controller("me/orders")
export class MyOrdersController {
  constructor(private readonly listOrders: ListOrders) {}

  @Get()
  async list(@CurrentPrincipal() principal: Principal, @Query(new ZodBody(orderListQuerySchema)) query: OrderListQuery): Promise<OrderListResponse> {
    return toOrderListResponse(unwrapOrThrow(await this.listOrders.execute({ ...query, by: { customerId: principal.accountId } })));
  }
}
