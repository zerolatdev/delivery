import { Module } from "@nestjs/common";
import { v7 as uuidv7 } from "uuid";
import { DbExecutor } from "../../platform/db/index.js";
import { CATALOG_API, type CatalogApi, CatalogModule } from "../catalog/index.js";
import { ORDERS_API, type OrdersApi, OrdersModule } from "../orders/index.js";
import { CancelDelivery } from "./application/cancel-delivery/cancel-delivery.handler.js";
import { OpenDelivery } from "./application/open-delivery/open-delivery.handler.js";
import { CancelDeliveryOnOrderCancelled, OpenDeliveryOnOrderAccepted } from "./application/order-events.subscribers.js";
import { SetAvailability } from "./application/set-availability/set-availability.handler.js";
import { AVAILABILITY_REPOSITORY, type AvailabilityRepository } from "./domain/ports/availability.repository.js";
import { DELIVERY_REPOSITORY, type DeliveryRepository } from "./domain/ports/delivery.repository.js";
import { DELIVERY_SOURCE, type DeliverySource } from "./domain/ports/delivery-source.js";
import { CourierAvailabilityController } from "./infrastructure/http/courier-availability.controller.js";
import { FacadesDeliverySource } from "./infrastructure/orders/facades.delivery-source.js";
import { DrizzleAvailabilityRepository } from "./infrastructure/persistence/drizzle-availability.repository.js";
import { DrizzleDeliveryRepository } from "./infrastructure/persistence/drizzle-delivery.repository.js";

/** Suscriptores de eventos de dispatch; app.module.ts los pasa al relay del outbox. */
export const DISPATCH_SUBSCRIBERS = Symbol("DISPATCH_SUBSCRIBERS");

@Module({
  imports: [OrdersModule, CatalogModule],
  controllers: [CourierAvailabilityController],
  providers: [
    { provide: DELIVERY_REPOSITORY, inject: [DbExecutor], useFactory: (ex: DbExecutor) => new DrizzleDeliveryRepository(ex) },
    { provide: AVAILABILITY_REPOSITORY, inject: [DbExecutor], useFactory: (ex: DbExecutor) => new DrizzleAvailabilityRepository(ex) },
    {
      provide: DELIVERY_SOURCE,
      inject: [ORDERS_API, CATALOG_API],
      useFactory: (orders: OrdersApi, catalog: CatalogApi) => new FacadesDeliverySource(orders, catalog),
    },
    {
      provide: SetAvailability,
      inject: [AVAILABILITY_REPOSITORY, DELIVERY_REPOSITORY],
      useFactory: (availability: AvailabilityRepository, deliveries: DeliveryRepository) => new SetAvailability(availability, deliveries),
    },
    {
      provide: DISPATCH_SUBSCRIBERS,
      inject: [DELIVERY_REPOSITORY, DELIVERY_SOURCE],
      useFactory: (deliveries: DeliveryRepository, source: DeliverySource) => [
        new OpenDeliveryOnOrderAccepted(new OpenDelivery(deliveries, source, uuidv7)),
        new CancelDeliveryOnOrderCancelled(new CancelDelivery(deliveries)),
      ],
    },
  ],
  exports: [DISPATCH_SUBSCRIBERS],
})
export class DispatchModule {}
