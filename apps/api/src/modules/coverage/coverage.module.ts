import { Module } from "@nestjs/common";
import { DbExecutor } from "../../platform/db/index.js";
import { CheckCoverage } from "./application/check-coverage/check-coverage.handler.js";
import { ListServiceAreas } from "./application/list-service-areas/list-service-areas.handler.js";
import { QuoteDeliveryFee } from "./application/quote-delivery-fee/quote-delivery-fee.handler.js";
import { COVERAGE_API, type CoverageApi } from "./coverage.api.js";
import { SERVICE_AREA_REPOSITORY, type ServiceAreaRepository } from "./domain/ports/service-area.repository.js";
import { CoverageController } from "./infrastructure/http/coverage.controller.js";
import { DrizzleServiceAreaRepository } from "./infrastructure/persistence/drizzle-service-area.repository.js";

@Module({
  controllers: [CoverageController],
  providers: [
    {
      provide: SERVICE_AREA_REPOSITORY,
      inject: [DbExecutor],
      useFactory: (executor: DbExecutor) => new DrizzleServiceAreaRepository(executor),
    },
    { provide: CheckCoverage, inject: [SERVICE_AREA_REPOSITORY], useFactory: (a: ServiceAreaRepository) => new CheckCoverage(a) },
    { provide: ListServiceAreas, inject: [SERVICE_AREA_REPOSITORY], useFactory: (a: ServiceAreaRepository) => new ListServiceAreas(a) },
    { provide: QuoteDeliveryFee, inject: [SERVICE_AREA_REPOSITORY], useFactory: (a: ServiceAreaRepository) => new QuoteDeliveryFee(a) },
    {
      provide: COVERAGE_API,
      inject: [CheckCoverage, QuoteDeliveryFee],
      useFactory: (check: CheckCoverage, quote: QuoteDeliveryFee): CoverageApi => ({
        isInsideServiceArea: (point) => check.execute(point),
        quoteDeliveryFee: (pickup, dropoff) => quote.execute(pickup, dropoff),
        quoteDeliveryFees: (pickups, dropoff) => quote.executeMany(pickups, dropoff),
      }),
    },
  ],
  exports: [COVERAGE_API],
})
export class CoverageModule {}
