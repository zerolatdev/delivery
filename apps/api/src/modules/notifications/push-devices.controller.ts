import { Body, Controller, Delete, HttpCode, Param, Put } from "@nestjs/common";
import { type RegisterPushDeviceRequest, registerPushDeviceRequestSchema } from "@delivery/shared";
import { CurrentPrincipal, type Principal } from "../../platform/auth/index.js";
import { unwrapOrThrow, ZodBody } from "../../platform/http/index.js";
import { PushDevicesService } from "./push-devices.service.js";

/** Cualquier cuenta autenticada (cliente, comercio o repartidor) registra su dispositivo. */
@Controller("me/push-devices")
export class PushDevicesController {
  constructor(private readonly devices: PushDevicesService) {}

  @Put()
  @HttpCode(204)
  async register(
    @CurrentPrincipal() principal: Principal,
    @Body(new ZodBody(registerPushDeviceRequestSchema)) body: RegisterPushDeviceRequest,
  ): Promise<void> {
    unwrapOrThrow(await this.devices.register(principal.accountId, body));
  }

  @Delete(":token")
  @HttpCode(204)
  async unregister(@CurrentPrincipal() principal: Principal, @Param("token") token: string): Promise<void> {
    await this.devices.unregister(principal.accountId, token);
  }
}
