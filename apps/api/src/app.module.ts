import { Module } from "@nestjs/common";
import { ConfigModule } from "./platform/config/config.module.js";
import { DbModule } from "./platform/db/db.module.js";
import { CoverageModule } from "./modules/coverage/index.js";
import { CustomersModule } from "./modules/customers/index.js";
import { IDENTITY_SUBSCRIBERS, IdentityModule } from "./modules/identity/index.js";
import { LegalModule } from "./modules/legal/index.js";
import { HealthModule } from "./platform/health/health.module.js";
import { PlatformHttpModule } from "./platform/http/index.js";
import { LoggerModule } from "./platform/logger/index.js";
import { OutboxModule, OutboxRelayModule } from "./platform/outbox/index.js";

@Module({
  imports: [ConfigModule, LoggerModule, DbModule, OutboxModule, PlatformHttpModule, HealthModule, IdentityModule, LegalModule, CoverageModule, CustomersModule, OutboxRelayModule.forRoot({ imports: [IdentityModule], subscribers: [IDENTITY_SUBSCRIBERS] })],
})
export class AppModule {}
