import { Body, Controller, Get, Headers, HttpCode, Param, Post } from "@nestjs/common";
import {
  type AvailableDeliveriesResponse,
  type ConfirmDeliveryRequest,
  type CourierDeliveryResponse,
  confirmDeliveryRequestSchema,
  IDEMPOTENCY_KEY_HEADER,
  type ReleaseDeliveryRequest,
  releaseDeliveryRequestSchema,
  type ReportDeliveryFailureRequest,
  reportDeliveryFailureRequestSchema,
} from "@delivery/shared";
import { CurrentPrincipal, type Principal, RequireRoles } from "../../../../platform/auth/index.js";
import { idempotencyKey, unwrapOrThrow, ZodBody } from "../../../../platform/http/index.js";
import { AcceptDelivery } from "../../application/accept-delivery/accept-delivery.handler.js";
import { type CourierAction, RunCourierAction } from "../../application/run-courier-action/run-courier-action.handler.js";
import { ListAvailableDeliveries } from "../../application/list-available-deliveries/list-available-deliveries.handler.js";
import { GetMyDelivery } from "../../application/get-my-delivery/get-my-delivery.handler.js";
import { toActiveDelivery, toAvailableDelivery } from "./delivery.presenter.js";

@RequireRoles("courier")
@Controller("courier")
export class CourierDeliveriesController {
  constructor(
    private readonly listAvailable: ListAvailableDeliveries,
    private readonly accept: AcceptDelivery,
    private readonly myDelivery: GetMyDelivery,
    private readonly courierAction: RunCourierAction,
  ) {}

  @Get("deliveries/available")
  async available(@CurrentPrincipal() principal: Principal): Promise<AvailableDeliveriesResponse> {
    const deliveries = unwrapOrThrow(await this.listAvailable.execute(principal.accountId));
    return { deliveries: deliveries.map(toAvailableDelivery) };
  }

  /** La entrega en curso del repartidor (la app la consulta al abrir). */
  @Get("me/delivery")
  async mine(@CurrentPrincipal() principal: Principal): Promise<CourierDeliveryResponse> {
    const delivery = await this.myDelivery.execute(principal.accountId);
    return { delivery: delivery && toActiveDelivery(delivery) };
  }

  @Post("deliveries/:id/accept")
  @HttpCode(200)
  async acceptDelivery(
    @CurrentPrincipal() principal: Principal,
    @Param("id") id: string,
    @Headers(IDEMPOTENCY_KEY_HEADER) key: string | undefined,
  ): Promise<CourierDeliveryResponse> {
    const delivery = unwrapOrThrow(await this.accept.execute(principal.accountId, id, idempotencyKey(key, true), new Date()));
    return { delivery: toActiveDelivery(delivery) };
  }

  @Post("deliveries/:id/pickup")
  @HttpCode(200)
  pickup(@CurrentPrincipal() p: Principal, @Param("id") id: string, @Headers(IDEMPOTENCY_KEY_HEADER) key: string | undefined) {
    return this.run(p, id, key, { type: "pickup" });
  }

  /** En efectivo, `cashCollected` debe ser el total del pedido (CASH_AMOUNT_MISMATCH si no). */
  @Post("deliveries/:id/deliver")
  @HttpCode(200)
  deliver(
    @CurrentPrincipal() p: Principal,
    @Param("id") id: string,
    @Headers(IDEMPOTENCY_KEY_HEADER) key: string | undefined,
    @Body(new ZodBody(confirmDeliveryRequestSchema)) body: ConfirmDeliveryRequest,
  ) {
    return this.run(p, id, key, { type: "deliver", cashCollectedCents: body.cashCollected?.cents ?? null });
  }

  @Post("deliveries/:id/failure")
  @HttpCode(200)
  fail(
    @CurrentPrincipal() p: Principal,
    @Param("id") id: string,
    @Headers(IDEMPOTENCY_KEY_HEADER) key: string | undefined,
    @Body(new ZodBody(reportDeliveryFailureRequestSchema)) body: ReportDeliveryFailureRequest,
  ) {
    return this.run(p, id, key, { type: "fail", ...body });
  }

  /** Soltar la entrega antes del retiro: vuelve a quedar abierta para los demás. */
  @Post("deliveries/:id/release")
  @HttpCode(200)
  release(
    @CurrentPrincipal() p: Principal,
    @Param("id") id: string,
    @Headers(IDEMPOTENCY_KEY_HEADER) key: string | undefined,
    @Body(new ZodBody(releaseDeliveryRequestSchema)) body: ReleaseDeliveryRequest,
  ) {
    return this.run(p, id, key, { type: "release", ...body });
  }

  private async run(p: Principal, id: string, key: string | undefined, action: CourierAction): Promise<CourierDeliveryResponse> {
    const delivery = unwrapOrThrow(await this.courierAction.execute(p.accountId, id, idempotencyKey(key, true), action, new Date()));
    return { delivery: delivery && toActiveDelivery(delivery) };
  }
}
