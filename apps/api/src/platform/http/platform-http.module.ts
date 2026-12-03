import { type MiddlewareConsumer, Module, type NestModule } from "@nestjs/common";
import { APP_FILTER } from "@nestjs/core";
import { ProblemDetailsFilter } from "./problem-details.filter.js";
import { RateLimitModule } from "./rate-limit.js";
import { RequestIdMiddleware } from "./request-id.middleware.js";

/** Comportamiento HTTP transversal: id de correlación, errores problem+json y límites de pedidos. */
@Module({
  imports: [RateLimitModule],
  providers: [{ provide: APP_FILTER, useClass: ProblemDetailsFilter }],
})
export class PlatformHttpModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestIdMiddleware).forRoutes("{*path}");
  }
}
