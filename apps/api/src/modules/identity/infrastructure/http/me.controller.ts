import { Controller, Get } from "@nestjs/common";
import type { MeResponse } from "@delivery/shared";
import { CurrentPrincipal, type Principal } from "../../../../platform/auth/index.js";
import { unwrapOrThrow } from "../../../../platform/http/index.js";
import { GetMe } from "../../application/get-me/get-me.handler.js";

@Controller("me")
export class MeController {
  constructor(private readonly getMe: GetMe) {}

  @Get()
  async get(@CurrentPrincipal() principal: Principal): Promise<MeResponse> {
    const { id, email, status, roles } = unwrapOrThrow(await this.getMe.execute(principal.accountId));
    return { account: { id, email, status }, roles: [...roles] };
  }
}
