import { Body, Controller, Get, Patch } from "@nestjs/common";
import {
  type CustomerProfileResponse,
  type UpdateCustomerProfileRequest,
  updateCustomerProfileRequestSchema,
} from "@delivery/shared";
import { CurrentPrincipal, type Principal, RequireRoles } from "../../../../platform/auth/index.js";
import { unwrapOrThrow, ZodBody } from "../../../../platform/http/index.js";
import { GetProfile } from "../../application/get-profile/get-profile.handler.js";
import { UpdateProfile } from "../../application/update-profile/update-profile.handler.js";
import type { CustomerProfile } from "../../domain/customer-profile.js";

const toResponse = (profile: CustomerProfile | null): CustomerProfileResponse => ({
  profile: profile && { fullName: profile.fullName, phone: profile.phone, phoneVerified: profile.phoneVerifiedAt !== null },
});

@RequireRoles("customer")
@Controller("me/profile")
export class MeProfileController {
  constructor(
    private readonly getProfile: GetProfile,
    private readonly updateProfile: UpdateProfile,
  ) {}

  @Get()
  async get(@CurrentPrincipal() principal: Principal): Promise<CustomerProfileResponse> {
    return toResponse(await this.getProfile.execute(principal.accountId));
  }

  /** Idempotente: aplicar los mismos cambios deja el mismo perfil. */
  @Patch()
  async update(
    @CurrentPrincipal() principal: Principal,
    @Body(new ZodBody(updateCustomerProfileRequestSchema)) body: UpdateCustomerProfileRequest,
  ): Promise<CustomerProfileResponse> {
    return toResponse(unwrapOrThrow(await this.updateProfile.execute(principal.accountId, body)));
  }
}
