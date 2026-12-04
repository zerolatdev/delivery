import { Module } from "@nestjs/common";
import { z } from "zod";
import { v7 as uuidv7 } from "uuid";
import { DbExecutor, UNIT_OF_WORK, type UnitOfWork } from "../../platform/db/index.js";
import type { AccountId } from "../../shared-kernel/index.js";
import { COVERAGE_API, type CoverageApi, CoverageModule } from "../coverage/index.js";
import { IDENTITY_API, type IdentityApi, IdentityModule } from "../identity/index.js";
import { CreateAddress } from "./application/create-address/create-address.handler.js";
import { EraseCustomerDataOnAccountDeleted } from "./application/erase-customer-data/erase-customer-data.subscriber.js";
import { DeleteAddress } from "./application/delete-address/delete-address.handler.js";
import { GetProfile } from "./application/get-profile/get-profile.handler.js";
import { ListAddresses } from "./application/list-addresses/list-addresses.handler.js";
import { RegisterCustomer } from "./application/register-customer/register-customer.handler.js";
import { SetDefaultAddress } from "./application/set-default-address/set-default-address.handler.js";
import { UpdateAddress } from "./application/update-address/update-address.handler.js";
import { UpdateProfile } from "./application/update-profile/update-profile.handler.js";
import { CUSTOMERS_API, type CustomersApi } from "./customers.api.js";
import type { AddressId } from "./domain/address.js";
import { ADDRESS_REPOSITORY, type AddressRepository } from "./domain/ports/address.repository.js";
import { CUSTOMER_DATA_ERASER, type CustomerDataEraser } from "./domain/ports/customer-data-eraser.js";
import { COVERAGE_CHECKER, type CoverageChecker } from "./domain/ports/coverage-checker.js";
import { CUSTOMER_PROFILE_REPOSITORY, type CustomerProfileRepository } from "./domain/ports/customer-profile.repository.js";
import { IDENTITY_GATEWAY, type IdentityGateway } from "./domain/ports/identity-gateway.js";
import { CoverageApiChecker } from "./infrastructure/coverage/coverage-api.checker.js";
import { AddressesController } from "./infrastructure/http/addresses.controller.js";
import { AuthRegisterController } from "./infrastructure/http/auth-register.controller.js";
import { MeProfileController } from "./infrastructure/http/me-profile.controller.js";
import { IdentityApiGateway } from "./infrastructure/identity/identity-api.gateway.js";
import { DrizzleAddressRepository } from "./infrastructure/persistence/drizzle-address.repository.js";
import { CustomersPersonalDataSource } from "./infrastructure/privacy/customers-personal-data.source.js";
import { DrizzleCustomerDataEraser } from "./infrastructure/persistence/drizzle-customer-data-eraser.js";
import { DrizzleCustomerProfileRepository } from "./infrastructure/persistence/drizzle-customer-profile.repository.js";

/** Suscriptores de eventos de customers; app.module.ts los pasa al relay del outbox. */
export const CUSTOMERS_SUBSCRIBERS = Symbol("CUSTOMERS_SUBSCRIBERS");
/** Fuentes de la exportación de datos personales; app.module.ts las pasa a PrivacyModule. */
export const CUSTOMERS_DATA_SOURCES = Symbol("CUSTOMERS_DATA_SOURCES");

@Module({
  imports: [IdentityModule, CoverageModule],
  controllers: [AuthRegisterController, MeProfileController, AddressesController],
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
    { provide: GetProfile, inject: [CUSTOMER_PROFILE_REPOSITORY], useFactory: (p: CustomerProfileRepository) => new GetProfile(p) },
    { provide: UpdateProfile, inject: [CUSTOMER_PROFILE_REPOSITORY], useFactory: (p: CustomerProfileRepository) => new UpdateProfile(p) },
    { provide: COVERAGE_CHECKER, inject: [COVERAGE_API], useFactory: (coverage: CoverageApi) => new CoverageApiChecker(coverage) },
    { provide: ADDRESS_REPOSITORY, inject: [DbExecutor], useFactory: (executor: DbExecutor) => new DrizzleAddressRepository(executor) },
    {
      provide: ListAddresses,
      inject: [ADDRESS_REPOSITORY, COVERAGE_CHECKER],
      useFactory: (addresses: AddressRepository, coverage: CoverageChecker) => new ListAddresses(addresses, coverage),
    },
    {
      provide: CreateAddress,
      inject: [UNIT_OF_WORK, ADDRESS_REPOSITORY, COVERAGE_CHECKER],
      useFactory: (uow: UnitOfWork, addresses: AddressRepository, coverage: CoverageChecker) =>
        new CreateAddress({ uow, addresses, coverage, newAddressId: () => uuidv7() as AddressId, now: () => new Date() }),
    },
    {
      provide: UpdateAddress,
      inject: [ADDRESS_REPOSITORY, COVERAGE_CHECKER],
      useFactory: (addresses: AddressRepository, coverage: CoverageChecker) => new UpdateAddress(addresses, coverage),
    },
    {
      provide: SetDefaultAddress,
      inject: [UNIT_OF_WORK, ADDRESS_REPOSITORY],
      useFactory: (uow: UnitOfWork, addresses: AddressRepository) => new SetDefaultAddress(uow, addresses),
    },
    {
      provide: DeleteAddress,
      inject: [UNIT_OF_WORK, ADDRESS_REPOSITORY],
      useFactory: (uow: UnitOfWork, addresses: AddressRepository) => new DeleteAddress(uow, addresses, () => new Date()),
    },
    { provide: CUSTOMERS_DATA_SOURCES, inject: [DbExecutor], useFactory: (ex: DbExecutor) => [new CustomersPersonalDataSource(ex)] },
    { provide: CUSTOMER_DATA_ERASER, inject: [DbExecutor], useFactory: (ex: DbExecutor) => new DrizzleCustomerDataEraser(ex) },
    {
      provide: CUSTOMERS_SUBSCRIBERS,
      inject: [CUSTOMER_DATA_ERASER],
      useFactory: (eraser: CustomerDataEraser) => [new EraseCustomerDataOnAccountDeleted(eraser)],
    },
    {
      provide: CUSTOMERS_API,
      inject: [ADDRESS_REPOSITORY],
      useFactory: (addresses: AddressRepository): CustomersApi => ({
        findAddress: async (accountId, addressId) => {
          if (!z.uuid().safeParse(addressId).success) return null;
          const address = await addresses.findLive(accountId as AccountId, addressId.toLowerCase() as AddressId);
          return address && {
            label: address.label,
            location: address.location,
            reference: address.reference,
            street: address.street,
            neighborhood: address.neighborhood,
          };
        },
      }),
    },
  ],
  exports: [CUSTOMERS_SUBSCRIBERS, CUSTOMERS_DATA_SOURCES, CUSTOMERS_API],
})
export class CustomersModule {}
