import { Module } from "@nestjs/common";
import { DbExecutor } from "../../platform/db/index.js";
import { SetAvailability } from "./application/set-availability/set-availability.handler.js";
import { AVAILABILITY_REPOSITORY, type AvailabilityRepository } from "./domain/ports/availability.repository.js";
import { DELIVERY_REPOSITORY, type DeliveryRepository } from "./domain/ports/delivery.repository.js";
import { CourierAvailabilityController } from "./infrastructure/http/courier-availability.controller.js";
import { DrizzleAvailabilityRepository } from "./infrastructure/persistence/drizzle-availability.repository.js";
import { DrizzleDeliveryRepository } from "./infrastructure/persistence/drizzle-delivery.repository.js";

@Module({
  controllers: [CourierAvailabilityController],
  providers: [
    { provide: DELIVERY_REPOSITORY, inject: [DbExecutor], useFactory: (ex: DbExecutor) => new DrizzleDeliveryRepository(ex) },
    { provide: AVAILABILITY_REPOSITORY, inject: [DbExecutor], useFactory: (ex: DbExecutor) => new DrizzleAvailabilityRepository(ex) },
    {
      provide: SetAvailability,
      inject: [AVAILABILITY_REPOSITORY, DELIVERY_REPOSITORY],
      useFactory: (availability: AvailabilityRepository, deliveries: DeliveryRepository) => new SetAvailability(availability, deliveries),
    },
  ],
})
export class DispatchModule {}
