import { type MiddlewareConsumer, Module, type NestModule } from "@nestjs/common";
import { APP_FILTER } from "@nestjs/core";
import { ProblemDetailsFilter } from "./problem-details.filter.js";
import { RequestIdMiddleware } from "./request-id.middleware.js";

/** Comportamiento HTTP transversal: id de correlación y errores problem+json. */
@Module({
  providers: [{ provide: APP_FILTER, useClass: ProblemDetailsFilter }],
})
export class PlatformHttpModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestIdMiddleware).forRoutes("{*path}");
  }
}
