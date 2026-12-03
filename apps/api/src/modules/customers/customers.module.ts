import { Module } from "@nestjs/common";
import { DbExecutor } from "../../platform/db/index.js";
import { IDENTITY_API, type IdentityApi, IdentityModule } from "../identity/index.js";
import { RegisterCustomer } from "./application/register-customer/register-customer.handler.js";
import { CUSTOMER_PROFILE_REPOSITORY, type CustomerProfileRepository } from "./domain/ports/customer-profile.repository.js";
import { IDENTITY_GATEWAY, type IdentityGateway } from "./domain/ports/identity-gateway.js";
import { AuthRegisterController } from "./infrastructure/http/auth-register.controller.js";
import { IdentityApiGateway } from "./infrastructure/identity/identity-api.gateway.js";
import { DrizzleCustomerProfileRepository } from "./infrastructure/persistence/drizzle-customer-profile.repository.js";

@Module({
  imports: [IdentityModule],
  controllers: [AuthRegisterController],
  providers: [
    { provide: IDENTITY_GATEWAY, inject: [IDENTITY_API], useFactory: (identity: IdentityApi) => new IdentityApiGateway(identity) },
    {
      provide: CUSTOMER_PROFILE_REPOSITORY,
      inject: [DbExecutor],
      useFactory: (executor: DbExecutor) => new DrizzleCustomerProfileRepository(executor),
    },
    {
      provide: RegisterCustomer,
      inject: [IDENTITY_GATEWAY, CUSTOMER_PROFILE_REPOSITORY],
      useFactory: (identity: IdentityGateway, profiles: CustomerProfileRepository) => new RegisterCustomer(identity, profiles),
    },
  ],
})
export class CustomersModule {}
