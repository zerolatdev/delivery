import { Module } from "@nestjs/common";
import { v7 as uuidv7 } from "uuid";
import { ENV, type Env } from "../../platform/config/index.js";
import { DbExecutor, UNIT_OF_WORK, type UnitOfWork } from "../../platform/db/index.js";
import { LOGGER } from "../../platform/logger/index.js";
import { OUTBOX_WRITER, type OutboxWriter } from "../../platform/outbox/index.js";
import { CATALOG_API, type CatalogApi, CatalogModule } from "../catalog/index.js";
import { COVERAGE_API, type CoverageApi, CoverageModule } from "../coverage/index.js";
import { CUSTOMERS_API, type CustomersApi, CustomersModule } from "../customers/index.js";
import { CancelOrder } from "./application/cancel-order/cancel-order.handler.js";
import { ExpireUnansweredOrders } from "./application/expire-unanswered-orders/expire-unanswered-orders.handler.js";
import { GetOrder } from "./application/get-order/get-order.handler.js";
import { ListOrders } from "./application/list-orders/list-orders.handler.js";
import { MerchantOrderAction } from "./application/merchant-order-action/merchant-order-action.handler.js";
import { OrderCommandRunner } from "./application/run-order-command/order-command-runner.js";
import { PlaceOrder } from "./application/place-order/place-order.handler.js";
import { ResolveFailure } from "./application/resolve-failure/resolve-failure.handler.js";
import { QuoteCheckout } from "./application/quote-checkout/quote-checkout.handler.js";
import type { OrderId } from "./domain/order.js";
import { isAwaitingPickup, type OrderCommand } from "./domain/order-status.js";
import { ORDER_REPOSITORY, type OrderRepository } from "./domain/ports/order.repository.js";
import { ADDRESS_PROVIDER, type AddressProvider } from "./domain/ports/address-provider.js";
import { DELIVERY_FEE_QUOTER, type DeliveryFeeQuoter } from "./domain/ports/delivery-fee-quoter.js";
import { MENU_PRICER, type MenuPricer } from "./domain/ports/menu-pricer.js";
import { MERCHANT_STORE_LOOKUP, type MerchantStoreLookup } from "./domain/ports/merchant-store-lookup.js";
import { CatalogApiMenuPricer } from "./infrastructure/catalog/catalog-api.menu-pricer.js";
import { CatalogApiMerchantStoreLookup } from "./infrastructure/catalog/catalog-api.merchant-store-lookup.js";
import { CoverageApiFeeQuoter } from "./infrastructure/coverage/coverage-api.fee-quoter.js";
import { CustomersApiAddressProvider } from "./infrastructure/customers/customers-api.address-provider.js";
import { AdminOrdersController } from "./infrastructure/http/admin-orders.controller.js";
import { CheckoutController } from "./infrastructure/http/checkout.controller.js";
import { OrderDeadlinesPoller, type PollerLogger } from "./infrastructure/jobs/order-deadlines.poller.js";
import { MerchantOrdersController } from "./infrastructure/http/merchant-orders.controller.js";
import { MyOrdersController, OrdersController } from "./infrastructure/http/orders.controller.js";
import { DrizzleOrderRepository } from "./infrastructure/persistence/drizzle-order.repository.js";
import { ORDERS_API, type OrdersApi } from "./orders.api.js";
import { ok } from "../../shared-kernel/index.js";

@Module({
  imports: [CatalogModule, CustomersModule, CoverageModule],
  controllers: [CheckoutController, OrdersController, MyOrdersController, MerchantOrdersController, AdminOrdersController],
  providers: [
    { provide: MENU_PRICER, inject: [CATALOG_API], useFactory: (catalog: CatalogApi) => new CatalogApiMenuPricer(catalog) },
    {
      provide: ADDRESS_PROVIDER,
      inject: [CUSTOMERS_API],
      useFactory: (customers: CustomersApi) => new CustomersApiAddressProvider(customers),
    },
    { provide: DELIVERY_FEE_QUOTER, inject: [COVERAGE_API], useFactory: (coverage: CoverageApi) => new CoverageApiFeeQuoter(coverage) },
    {
      provide: QuoteCheckout,
      inject: [MENU_PRICER, ADDRESS_PROVIDER, DELIVERY_FEE_QUOTER],
      useFactory: (menu: MenuPricer, addresses: AddressProvider, fees: DeliveryFeeQuoter) => new QuoteCheckout(menu, addresses, fees),
    },
    {
      provide: ORDER_REPOSITORY,
      inject: [DbExecutor, OUTBOX_WRITER],
      useFactory: (executor: DbExecutor, outbox: OutboxWriter) => new DrizzleOrderRepository(executor, outbox),
    },
    {
      provide: PlaceOrder,
      inject: [UNIT_OF_WORK, ORDER_REPOSITORY, QuoteCheckout, ENV],
      useFactory: (uow: UnitOfWork, orders: OrderRepository, quote: QuoteCheckout, env: Env) =>
        new PlaceOrder({
          uow,
          orders,
          quote,
          newOrderId: () => uuidv7() as OrderId,
          merchantResponseMinutes: env.ORDER_MERCHANT_RESPONSE_MINUTES,
        }),
    },
    { provide: ListOrders, inject: [ORDER_REPOSITORY], useFactory: (orders: OrderRepository) => new ListOrders(orders) },
    { provide: GetOrder, inject: [ORDER_REPOSITORY], useFactory: (orders: OrderRepository) => new GetOrder(orders) },
    {
      provide: MERCHANT_STORE_LOOKUP,
      inject: [CATALOG_API],
      useFactory: (catalog: CatalogApi) => new CatalogApiMerchantStoreLookup(catalog),
    },
    {
      provide: OrderCommandRunner,
      inject: [UNIT_OF_WORK, ORDER_REPOSITORY],
      useFactory: (uow: UnitOfWork, orders: OrderRepository) => new OrderCommandRunner(uow, orders, () => new Date()),
    },
    {
      provide: MerchantOrderAction,
      inject: [MERCHANT_STORE_LOOKUP, OrderCommandRunner],
      useFactory: (stores: MerchantStoreLookup, runner: OrderCommandRunner) => new MerchantOrderAction(stores, runner),
    },
    { provide: CancelOrder, inject: [OrderCommandRunner], useFactory: (runner: OrderCommandRunner) => new CancelOrder(runner) },
    { provide: ResolveFailure, inject: [OrderCommandRunner], useFactory: (runner: OrderCommandRunner) => new ResolveFailure(runner) },
    {
      provide: ExpireUnansweredOrders,
      inject: [ORDER_REPOSITORY, OrderCommandRunner],
      useFactory: (orders: OrderRepository, runner: OrderCommandRunner) => new ExpireUnansweredOrders(orders, runner, () => new Date()),
    },
    {
      provide: OrderDeadlinesPoller,
      inject: [ExpireUnansweredOrders, LOGGER, ENV],
      useFactory: (expire: ExpireUnansweredOrders, logger: PollerLogger, env: Env) =>
        new OrderDeadlinesPoller(expire, logger, env.ORDER_DEADLINES_POLL_MS, env.ORDER_DEADLINES_ENABLED ?? env.NODE_ENV !== "test"),
    },
    {
      provide: ORDERS_API,
      inject: [ORDER_REPOSITORY, OrderCommandRunner],
      useFactory: (repo: OrderRepository, runner: OrderCommandRunner): OrdersApi => ({
        deliveryDetails: async (orderId) => {
          const order = await repo.findById(orderId as OrderId);
          if (!order) return null;
          const s = order.state;
          const { location, reference, street, neighborhood } = s.deliveryAddress;
          return {
            orderId: s.id,
            customerId: s.customerId,
            storeId: s.storeId,
            storeName: s.storeName,
            awaitingPickup: isAwaitingPickup(s.status),
            cashToCollect: s.pricing.total,
            subtotal: s.pricing.subtotal,
            deliveryFee: s.pricing.deliveryFee,
            dropoff: { location, reference, street, neighborhood },
          };
        },
        recordDispatchUpdate: async (orderId, update) => {
          const command =
            update.type === "courier_assigned"
              ? ({ type: "dispatch.courier_assigned", courierId: update.courierId } as const)
              : ({ type: "dispatch.courier_unassigned" } as const);
          const result = await runner.run(orderId, { type: "system", id: null }, command, null, () => true);
          return result.ok ? ok(undefined) : result;
        },
        applyCourierAction: async (orderId, courierId, action) => {
          const { type, ...details } = action;
          const command = { type: `courier.${type}`, ...details } as OrderCommand;
          const result = await runner.run(orderId, { type: "courier", id: courierId }, command, null, () => true);
          return result.ok ? ok(undefined) : result;
        },
      }),
    },
  ],
  exports: [ORDERS_API],
})
export class OrdersModule {}
