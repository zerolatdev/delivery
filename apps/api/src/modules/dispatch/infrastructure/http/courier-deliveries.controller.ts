import { Controller, Get, Headers, HttpCode, Param, Post } from "@nestjs/common";
import { type AvailableDeliveriesResponse, type CourierDeliveryResponse, IDEMPOTENCY_KEY_HEADER } from "@delivery/shared";
import { CurrentPrincipal, type Principal, RequireRoles } from "../../../../platform/auth/index.js";
import { idempotencyKey, unwrapOrThrow } from "../../../../platform/http/index.js";
import { AcceptDelivery } from "../../application/accept-delivery/accept-delivery.handler.js";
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
}
