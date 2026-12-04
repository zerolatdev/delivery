import { Body, Controller, Delete, HttpCode, Param, Post, Put } from "@nestjs/common";
import {
  type RegisterPushDeviceRequest,
  registerPushDeviceRequestSchema,
  type RegisterPushDeviceResponse,
  type VerifyPushDeviceRequest,
  verifyPushDeviceRequestSchema,
} from "@delivery/shared";
import { CurrentPrincipal, type Principal } from "../../platform/auth/index.js";
import { unwrapOrThrow, ZodBody } from "../../platform/http/index.js";
import { PushDevicesService } from "./push-devices.service.js";

/** Cualquier cuenta autenticada (cliente, comercio o repartidor) registra su dispositivo. */
@Controller("me/push-devices")
export class PushDevicesController {
  constructor(private readonly devices: PushDevicesService) {}

  @Put()
  @HttpCode(200)
  async register(
    @CurrentPrincipal() principal: Principal,
    @Body(new ZodBody(registerPushDeviceRequestSchema)) body: RegisterPushDeviceRequest,
  ): Promise<RegisterPushDeviceResponse> {
    return this.devices.register(principal.accountId, body);
  }

  @Post("verification")
  @HttpCode(204)
  async verify(
    @CurrentPrincipal() principal: Principal,
    @Body(new ZodBody(verifyPushDeviceRequestSchema)) body: VerifyPushDeviceRequest,
  ): Promise<void> {
    unwrapOrThrow(await this.devices.verify(principal.accountId, body));
  }

  @Delete(":token")
  @HttpCode(204)
  async unregister(@CurrentPrincipal() principal: Principal, @Param("token") token: string): Promise<void> {
    await this.devices.unregister(principal.accountId, token);
  }
}
