import { Body, Controller, Get, Headers, HttpCode, Inject, Param, Post, Query } from "@nestjs/common";
import {
  type AcceptOrderRequest,
  acceptOrderRequestSchema,
  IDEMPOTENCY_KEY_HEADER,
  MERCHANT_INBOX_STATUSES,
  type MerchantCancelOrderRequest,
  merchantCancelOrderRequestSchema,
  type MerchantInboxResponse,
  type OrderListQuery,
  orderListQuerySchema,
  type OrderListResponse,
  type OrderResponse,
  type RejectOrderRequest,
  rejectOrderRequestSchema,
} from "@delivery/shared";
import { CurrentPrincipal, type Principal, RequireRoles } from "../../../../platform/auth/index.js";
import { DomainHttpError, idempotencyKey, unwrapOrThrow, ZodBody } from "../../../../platform/http/index.js";
import { domainError } from "../../../../shared-kernel/index.js";
import { GetOrder } from "../../application/get-order/get-order.handler.js";
import { ListOrders } from "../../application/list-orders/list-orders.handler.js";
import { type MerchantCommand, MerchantOrderAction } from "../../application/merchant-order-action/merchant-order-action.handler.js";
import { MERCHANT_STORE_LOOKUP, type MerchantStoreLookup } from "../../domain/ports/merchant-store-lookup.js";
import { toOrderDto, toOrderListResponse } from "./order.presenter.js";

/** Tope de la bandeja completa: el de una página (50) por cada pestaña. */
const INBOX_LIMIT = 50 * MERCHANT_INBOX_STATUSES.length;

/** Bandeja del comercio. Todas las acciones aceptan Idempotency-Key (opcional) para reconocer reintentos. */
@RequireRoles("merchant")
@Controller("merchant/orders")
export class MerchantOrdersController {
  constructor(
    private readonly action: MerchantOrderAction,
    private readonly getOrder: GetOrder,
    @Inject(MERCHANT_STORE_LOOKUP) private readonly stores: MerchantStoreLookup,
    private readonly listOrders: ListOrders,
  ) {}

  /** Listado por estado (`?status=`), paginado. Una cuenta sin comercio ve la lista vacía. */
  @Get()
  async list(@CurrentPrincipal() principal: Principal, @Query(new ZodBody(orderListQuerySchema)) query: OrderListQuery): Promise<OrderListResponse> {
    const storeId = await this.stores.storeIdOf(principal.accountId);
    if (!storeId) return { orders: [], nextCursor: null };
    return toOrderListResponse(unwrapOrThrow(await this.listOrders.execute({ ...query, by: { storeId } })));
  }

  /** Todas las pestañas de la bandeja en una consulta. Va antes de `:id` para que no la tome como un id. */
  @Get("inbox")
  async inbox(@CurrentPrincipal() principal: Principal): Promise<MerchantInboxResponse> {
    const storeId = await this.stores.storeIdOf(principal.accountId);
    if (!storeId) return { orders: [] };
    const page = unwrapOrThrow(await this.listOrders.execute({ by: { storeId }, statusIn: MERCHANT_INBOX_STATUSES, limit: INBOX_LIMIT }));
    return { orders: toOrderListResponse(page).orders };
  }

  @Get(":id")
  async get(@CurrentPrincipal() principal: Principal, @Param("id") id: string): Promise<OrderResponse> {
    const storeId = await this.stores.storeIdOf(principal.accountId);
    return this.present(id, (storeOfOrder) => storeOfOrder === storeId);
  }

  @Post(":id/accept")
  @HttpCode(200)
  accept(
    @CurrentPrincipal() p: Principal,
    @Param("id") id: string,
    @Headers(IDEMPOTENCY_KEY_HEADER.toLowerCase()) key: string | undefined,
    @Body(new ZodBody(acceptOrderRequestSchema)) body: AcceptOrderRequest,
  ): Promise<OrderResponse> {
    return this.act(p, id, key, { type: "merchant.accept", ...body });
  }

  @Post(":id/reject")
  @HttpCode(200)
  reject(
    @CurrentPrincipal() p: Principal,
    @Param("id") id: string,
    @Headers(IDEMPOTENCY_KEY_HEADER.toLowerCase()) key: string | undefined,
    @Body(new ZodBody(rejectOrderRequestSchema)) body: RejectOrderRequest,
  ): Promise<OrderResponse> {
    return this.act(p, id, key, { type: "merchant.reject", ...body });
  }

  @Post(":id/ready")
  @HttpCode(200)
  ready(
    @CurrentPrincipal() p: Principal,
    @Param("id") id: string,
    @Headers(IDEMPOTENCY_KEY_HEADER.toLowerCase()) key: string | undefined,
  ): Promise<OrderResponse> {
    return this.act(p, id, key, { type: "merchant.mark_ready" });
  }

  @Post(":id/cancel")
  @HttpCode(200)
  cancel(
    @CurrentPrincipal() p: Principal,
    @Param("id") id: string,
    @Headers(IDEMPOTENCY_KEY_HEADER.toLowerCase()) key: string | undefined,
    @Body(new ZodBody(merchantCancelOrderRequestSchema)) body: MerchantCancelOrderRequest,
  ): Promise<OrderResponse> {
    return this.act(p, id, key, { type: "merchant.cancel", ...body });
  }

  private async act(p: Principal, id: string, key: string | undefined, command: MerchantCommand): Promise<OrderResponse> {
    const order = unwrapOrThrow(await this.action.execute(p.accountId, id, command, idempotencyKey(key, false)));
    return this.present(order.state.id, () => true);
  }

  private async present(id: string, ownsStore: (storeId: string) => boolean): Promise<OrderResponse> {
    const detail = await this.getOrder.execute(id, (o) => ownsStore(o.state.storeId));
    if (!detail.ok) throw new DomainHttpError(domainError("not_found", "NOT_FOUND", "Pedido no encontrado"));
    return { order: toOrderDto(detail.value.order, detail.value.timeline, "merchant") };
  }
}
