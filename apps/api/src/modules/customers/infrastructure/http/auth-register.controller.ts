import { Body, Controller, HttpCode, HttpStatus, Post, Req } from "@nestjs/common";
import {
  type RegisterCustomerRequest,
  registerCustomerRequestSchema,
  type RegisterCustomerResponse,
} from "@delivery/shared";
import type { Request } from "express";
import { Public } from "../../../../platform/auth/index.js";
import { unwrapOrThrow, ZodBody } from "../../../../platform/http/index.js";
import { RegisterCustomer } from "../../application/register-customer/register-customer.handler.js";

@Public()
@Controller("auth")
export class AuthRegisterController {
  constructor(private readonly registerCustomer: RegisterCustomer) {}

  /** 202 con el mismo cuerpo exista o no el correo. Idempotente por correo (unicidad natural). */
  @Post("register")
  @HttpCode(HttpStatus.ACCEPTED)
  async register(
    @Body(new ZodBody(registerCustomerRequestSchema)) body: RegisterCustomerRequest,
    @Req() req: Request,
  ): Promise<RegisterCustomerResponse> {
    // Evidencia del consentimiento. Detrás de un proxy, req.ip exige configurar "trust proxy".
    const evidence = { ip: req.ip ?? null, userAgent: req.get("user-agent")?.slice(0, 512) ?? null };
    unwrapOrThrow(await this.registerCustomer.execute({ ...body, evidence }));
    return { status: "check_email" };
  }
}
