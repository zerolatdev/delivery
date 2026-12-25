import { Module } from "@nestjs/common";
import { ConfigModule } from "./platform/config/config.module.js";
import { DbModule } from "./platform/db/db.module.js";
import { CatalogModule } from "./modules/catalog/index.js";
import { CoverageModule } from "./modules/coverage/index.js";
import { DISPATCH_SUBSCRIBERS, DispatchModule } from "./modules/dispatch/index.js";
import { CUSTOMERS_DATA_SOURCES, CUSTOMERS_SUBSCRIBERS, CustomersModule } from "./modules/customers/index.js";
import { IDENTITY_DATA_SOURCES, IDENTITY_SUBSCRIBERS, IdentityModule } from "./modules/identity/index.js";
import { FINANCE_SUBSCRIBERS, FinanceModule } from "./modules/finance/index.js";
import { LegalModule } from "./modules/legal/index.js";
import { NOTIFICATIONS_DATA_SOURCES, NOTIFICATIONS_SUBSCRIBERS, NotificationsModule } from "./modules/notifications/index.js";
import { OrdersModule } from "./modules/orders/index.js";
import { HealthModule } from "./platform/health/health.module.js";
import { PlatformHttpModule } from "./platform/http/index.js";
import { LoggerModule } from "./platform/logger/index.js";
import { OutboxModule, OutboxRelayModule } from "./platform/outbox/index.js";
import { PrivacyModule } from "./platform/privacy/index.js";

@Module({
  imports: [
    ConfigModule,
    LoggerModule,
    DbModule,
    OutboxModule,
    PlatformHttpModule,
    HealthModule,
    IdentityModule,
    LegalModule,
    CoverageModule,
    CustomersModule,
    CatalogModule,
    OrdersModule,
    FinanceModule,
    DispatchModule,
    NotificationsModule,
    OutboxRelayModule.forRoot({
      imports: [IdentityModule, CustomersModule, NotificationsModule, DispatchModule, FinanceModule],
      subscribers: [IDENTITY_SUBSCRIBERS, CUSTOMERS_SUBSCRIBERS, NOTIFICATIONS_SUBSCRIBERS, DISPATCH_SUBSCRIBERS, FINANCE_SUBSCRIBERS],
    }),
    PrivacyModule.forRoot({
      imports: [IdentityModule, CustomersModule, NotificationsModule],
      sources: [IDENTITY_DATA_SOURCES, CUSTOMERS_DATA_SOURCES, NOTIFICATIONS_DATA_SOURCES],
    }),
  ],
})
export class AppModule {}
