import { Module } from "@nestjs/common";
import { ENV, type Env } from "../../platform/config/index.js";
import { LOGGER } from "../../platform/logger/index.js";
import { v7 as uuidv7 } from "uuid";
import { DbExecutor, UNIT_OF_WORK, type UnitOfWork } from "../../platform/db/index.js";
import { OUTBOX_WRITER, type OutboxWriter } from "../../platform/outbox/index.js";
import { CATALOG_API, type CatalogApi, CatalogModule } from "../catalog/index.js";
import { FINANCE_API, type FinanceApi, FinanceModule } from "../finance/index.js";
import { ORDERS_API, type OrdersApi, OrdersModule } from "../orders/index.js";
import { AcceptDelivery } from "./application/accept-delivery/accept-delivery.handler.js";
import { CancelDelivery } from "./application/cancel-delivery/cancel-delivery.handler.js";
import { GetMyDelivery } from "./application/get-my-delivery/get-my-delivery.handler.js";
import { ListAvailableDeliveries } from "./application/list-available-deliveries/list-available-deliveries.handler.js";
import { OpenDelivery } from "./application/open-delivery/open-delivery.handler.js";
import { CancelDeliveryOnOrderCancelled, OpenDeliveryOnOrderAccepted } from "./application/order-events.subscribers.js";
import { GetDeliveryTracking } from "./application/get-delivery-tracking/get-delivery-tracking.handler.js";
import { PurgeOldPositions } from "./application/purge-old-positions/purge-old-positions.handler.js";
import { RecordPositions } from "./application/record-positions/record-positions.handler.js";
import { RunCourierAction } from "./application/run-courier-action/run-courier-action.handler.js";
import { SetAvailability } from "./application/set-availability/set-availability.handler.js";
import { DISPATCH_API, type DispatchApi } from "./dispatch.api.js";
import { AVAILABILITY_REPOSITORY, type AvailabilityRepository } from "./domain/ports/availability.repository.js";
import { CASH_ELIGIBILITY, type CashEligibility } from "./domain/ports/cash-eligibility.js";
import { DELIVERY_REPOSITORY, type DeliveryRepository } from "./domain/ports/delivery.repository.js";
import { DELIVERY_SOURCE, type DeliverySource } from "./domain/ports/delivery-source.js";
import { ORDER_PROGRESS, type OrderProgress } from "./domain/ports/order-progress.js";
import { CourierAvailabilityController } from "./infrastructure/http/courier-availability.controller.js";
import { CourierDeliveriesController } from "./infrastructure/http/courier-deliveries.controller.js";
import { FacadesDeliverySource } from "./infrastructure/orders/facades.delivery-source.js";
import { OrdersApiOrderProgress } from "./infrastructure/orders/orders-api.order-progress.js";
import { POSITION_STORE, type PositionStore } from "./domain/ports/position-store.js";
import { OrderTrackingController } from "./infrastructure/http/order-tracking.controller.js";
import { type JobLogger, PositionRetentionJob } from "./infrastructure/jobs/position-retention.job.js";
import { CourierPositionsController } from "./infrastructure/http/courier-positions.controller.js";
import { DrizzlePositionStore } from "./infrastructure/persistence/drizzle-position.store.js";
import { DrizzleAvailabilityRepository } from "./infrastructure/persistence/drizzle-availability.repository.js";
import { DrizzleDeliveryRepository } from "./infrastructure/persistence/drizzle-delivery.repository.js";

/** Suscriptores de eventos de dispatch; app.module.ts los pasa al relay del outbox. */
export const DISPATCH_SUBSCRIBERS = Symbol("DISPATCH_SUBSCRIBERS");

@Module({
  imports: [OrdersModule, CatalogModule, FinanceModule],
  controllers: [CourierAvailabilityController, CourierDeliveriesController, CourierPositionsController, OrderTrackingController],
  providers: [
    {
      provide: DELIVERY_REPOSITORY,
      inject: [DbExecutor, OUTBOX_WRITER],
      useFactory: (ex: DbExecutor, outbox: OutboxWriter) => new DrizzleDeliveryRepository(ex, outbox),
    },
    { provide: AVAILABILITY_REPOSITORY, inject: [DbExecutor], useFactory: (ex: DbExecutor) => new DrizzleAvailabilityRepository(ex) },
    {
      provide: DELIVERY_SOURCE,
      inject: [ORDERS_API, CATALOG_API, FINANCE_API],
      useFactory: (orders: OrdersApi, catalog: CatalogApi, finance: FinanceApi) => new FacadesDeliverySource(orders, catalog, finance),
    },
    { provide: ORDER_PROGRESS, inject: [ORDERS_API], useFactory: (orders: OrdersApi) => new OrdersApiOrderProgress(orders) },
    {
      provide: ListAvailableDeliveries,
      inject: [DELIVERY_REPOSITORY, AVAILABILITY_REPOSITORY],
      useFactory: (deliveries: DeliveryRepository, availability: AvailabilityRepository) => new ListAvailableDeliveries(deliveries, availability),
    },
    { provide: GetMyDelivery, inject: [DELIVERY_REPOSITORY], useFactory: (deliveries: DeliveryRepository) => new GetMyDelivery(deliveries) },
    {
      provide: CASH_ELIGIBILITY,
      inject: [FINANCE_API],
      useFactory: (finance: FinanceApi): CashEligibility => ({ canTakeCash: (courierId) => finance.courierCanTakeCash(courierId) }),
    },
    {
      provide: AcceptDelivery,
      inject: [UNIT_OF_WORK, DELIVERY_REPOSITORY, AVAILABILITY_REPOSITORY, ORDER_PROGRESS, CASH_ELIGIBILITY],
      useFactory: (
        uow: UnitOfWork,
        deliveries: DeliveryRepository,
        availability: AvailabilityRepository,
        orders: OrderProgress,
        cash: CashEligibility,
      ) => new AcceptDelivery({ uow, deliveries, availability, orders, cash }),
    },
    { provide: POSITION_STORE, inject: [DbExecutor], useFactory: (ex: DbExecutor) => new DrizzlePositionStore(ex) },
    {
      provide: GetDeliveryTracking,
      inject: [DELIVERY_REPOSITORY, POSITION_STORE],
      useFactory: (deliveries: DeliveryRepository, positions: PositionStore) => new GetDeliveryTracking(deliveries, positions),
    },
    { provide: PurgeOldPositions, inject: [POSITION_STORE], useFactory: (positions: PositionStore) => new PurgeOldPositions(positions) },
    {
      provide: PositionRetentionJob,
      inject: [PurgeOldPositions, LOGGER, ENV],
      useFactory: (purge: PurgeOldPositions, logger: JobLogger, env: Env) => new PositionRetentionJob(purge, logger, env.NODE_ENV !== "test"),
    },
    {
      provide: RecordPositions,
      inject: [DELIVERY_REPOSITORY, POSITION_STORE],
      useFactory: (deliveries: DeliveryRepository, positions: PositionStore) => new RecordPositions(deliveries, positions),
    },
    {
      provide: RunCourierAction,
      inject: [UNIT_OF_WORK, DELIVERY_REPOSITORY, ORDER_PROGRESS],
      useFactory: (uow: UnitOfWork, deliveries: DeliveryRepository, orders: OrderProgress) => new RunCourierAction(uow, deliveries, orders),
    },
    {
      provide: SetAvailability,
      inject: [AVAILABILITY_REPOSITORY, DELIVERY_REPOSITORY],
      useFactory: (availability: AvailabilityRepository, deliveries: DeliveryRepository) => new SetAvailability(availability, deliveries),
    },
    {
      provide: DISPATCH_API,
      inject: [AVAILABILITY_REPOSITORY],
      useFactory: (availability: AvailabilityRepository): DispatchApi => ({ availableCourierIds: () => availability.availableCourierIds() }),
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
  exports: [DISPATCH_SUBSCRIBERS, DISPATCH_API],
})
export class DispatchModule {}
