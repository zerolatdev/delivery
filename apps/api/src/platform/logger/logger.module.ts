import { Global, type MiddlewareConsumer, Module, type NestModule } from "@nestjs/common";
import type { DestinationStream } from "pino";
import { ENV } from "../config/config.module.js";
import type { Env } from "../config/env.js";
import { createLogger } from "./logger.js";
import { PinoNestLogger } from "./pino-nest-logger.js";
import { RequestLogMiddleware } from "./request-log.middleware.js";
import { LOG_DESTINATION, LOGGER } from "./tokens.js";

@Global()
@Module({
  providers: [
    { provide: LOG_DESTINATION, useValue: null },
    {
      provide: LOGGER,
      inject: [ENV, LOG_DESTINATION],
      useFactory: (env: Env, destination: DestinationStream | null) =>
        createLogger(env.LOG_LEVEL, destination ?? undefined),
    },
    PinoNestLogger,
  ],
  exports: [LOGGER, PinoNestLogger],
})
export class LoggerModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestLogMiddleware).forRoutes("{*path}");
  }
}
