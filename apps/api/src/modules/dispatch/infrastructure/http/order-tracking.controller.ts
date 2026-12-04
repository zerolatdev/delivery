import { Controller, Get, Param } from "@nestjs/common";
import type { OrderTrackingResponse } from "@delivery/shared";
import { CurrentPrincipal, type Principal, RequireRoles } from "../../../../platform/auth/index.js";
import { unwrapOrThrow } from "../../../../platform/http/index.js";
import { GetDeliveryTracking } from "../../application/get-delivery-tracking/get-delivery-tracking.handler.js";

/** Vive en dispatch (dueño de la entrega y las posiciones) aunque la ruta cuelgue del pedido. */
@RequireRoles("customer")
@Controller("orders")
export class OrderTrackingController {
  constructor(private readonly tracking: GetDeliveryTracking) {}

  /** La app lo consulta cada 10 s solo con la pantalla enfocada. */
  @Get(":id/tracking")
  async get(@CurrentPrincipal() principal: Principal, @Param("id") id: string): Promise<OrderTrackingResponse> {
    return unwrapOrThrow(await this.tracking.execute(principal.accountId, id, new Date()));
  }
}
