import { Module } from "@nestjs/common";
import { ConfigModule } from "./platform/config/config.module.js";
import { DbModule } from "./platform/db/db.module.js";
import { IdentityModule } from "./modules/identity/index.js";
import { LegalModule } from "./modules/legal/index.js";
import { HealthModule } from "./platform/health/health.module.js";
import { PlatformHttpModule } from "./platform/http/index.js";
import { LoggerModule } from "./platform/logger/index.js";

@Module({
  imports: [ConfigModule, LoggerModule, DbModule, PlatformHttpModule, HealthModule, IdentityModule, LegalModule],
})
export class AppModule {}
