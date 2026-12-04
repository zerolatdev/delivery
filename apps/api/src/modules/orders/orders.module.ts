import { Module } from "@nestjs/common";
import { CATALOG_API, type CatalogApi, CatalogModule } from "../catalog/index.js";
import { COVERAGE_API, type CoverageApi, CoverageModule } from "../coverage/index.js";
import { CUSTOMERS_API, type CustomersApi, CustomersModule } from "../customers/index.js";
import { QuoteCheckout } from "./application/quote-checkout/quote-checkout.handler.js";
import { ADDRESS_PROVIDER, type AddressProvider } from "./domain/ports/address-provider.js";
import { DELIVERY_FEE_QUOTER, type DeliveryFeeQuoter } from "./domain/ports/delivery-fee-quoter.js";
import { MENU_PRICER, type MenuPricer } from "./domain/ports/menu-pricer.js";
import { CatalogApiMenuPricer } from "./infrastructure/catalog/catalog-api.menu-pricer.js";
import { CoverageApiFeeQuoter } from "./infrastructure/coverage/coverage-api.fee-quoter.js";
import { CustomersApiAddressProvider } from "./infrastructure/customers/customers-api.address-provider.js";
import { CheckoutController } from "./infrastructure/http/checkout.controller.js";

@Module({
  imports: [CatalogModule, CustomersModule, CoverageModule],
  controllers: [CheckoutController],
  providers: [
    { provide: MENU_PRICER, inject: [CATALOG_API], useFactory: (catalog: CatalogApi) => new CatalogApiMenuPricer(catalog) },
    {
      provide: ADDRESS_PROVIDER,
      inject: [CUSTOMERS_API],
      useFactory: (customers: CustomersApi) => new CustomersApiAddressProvider(customers),
    },
    { provide: DELIVERY_FEE_QUOTER, inject: [COVERAGE_API], useFactory: (coverage: CoverageApi) => new CoverageApiFeeQuoter(coverage) },
    {
      provide: QuoteCheckout,
      inject: [MENU_PRICER, ADDRESS_PROVIDER, DELIVERY_FEE_QUOTER],
      useFactory: (menu: MenuPricer, addresses: AddressProvider, fees: DeliveryFeeQuoter) => new QuoteCheckout(menu, addresses, fees),
    },
  ],
})
export class OrdersModule {}
