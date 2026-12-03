import { Module } from "@nestjs/common";
import { ConfigModule } from "./platform/config/config.module.js";
import { DbModule } from "./platform/db/db.module.js";
import { HealthModule } from "./platform/health/health.module.js";
import { PlatformHttpModule } from "./platform/http/index.js";
import { LoggerModule } from "./platform/logger/index.js";

@Module({
  imports: [ConfigModule, LoggerModule, DbModule, PlatformHttpModule, HealthModule],
})
export class AppModule {}
