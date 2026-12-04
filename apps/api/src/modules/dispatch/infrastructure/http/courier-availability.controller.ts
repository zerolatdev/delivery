import { Body, Controller, Get, Put } from "@nestjs/common";
import {
  type CourierAvailabilityResponse,
  type SetCourierAvailabilityRequest,
  setCourierAvailabilityRequestSchema,
} from "@delivery/shared";
import { CurrentPrincipal, type Principal, RequireRoles } from "../../../../platform/auth/index.js";
import { unwrapOrThrow, ZodBody } from "../../../../platform/http/index.js";
import { SetAvailability } from "../../application/set-availability/set-availability.handler.js";

@RequireRoles("courier")
@Controller("courier/me/availability")
export class CourierAvailabilityController {
  constructor(private readonly availability: SetAvailability) {}

  @Get()
  async get(@CurrentPrincipal() principal: Principal): Promise<CourierAvailabilityResponse> {
    return this.availability.current(principal.accountId);
  }

  /** Idempotente: repetir el mismo valor devuelve el mismo turno. */
  @Put()
  async set(
    @CurrentPrincipal() principal: Principal,
    @Body(new ZodBody(setCourierAvailabilityRequestSchema)) body: SetCourierAvailabilityRequest,
  ): Promise<CourierAvailabilityResponse> {
    return unwrapOrThrow(await this.availability.execute(principal.accountId, body.online, new Date()));
  }
}
