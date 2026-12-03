import { Module } from "@nestjs/common";
import { ConfigModule } from "./platform/config/config.module.js";
import { DbModule } from "./platform/db/db.module.js";
import { HealthModule } from "./platform/health/health.module.js";
import { PlatformHttpModule } from "./platform/http/index.js";

@Module({
  imports: [ConfigModule, DbModule, PlatformHttpModule, HealthModule],
})
export class AppModule {}
