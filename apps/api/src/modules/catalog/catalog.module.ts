import { Module } from "@nestjs/common";
import { v7 as uuidv7 } from "uuid";
import { DbExecutor, UNIT_OF_WORK, type UnitOfWork } from "../../platform/db/index.js";
import type { AccountId } from "../../shared-kernel/index.js";
import { COVERAGE_API, type CoverageApi, CoverageModule } from "../coverage/index.js";
import { ArchiveProduct } from "./application/archive-product/archive-product.handler.js";
import { GetOwnMenu } from "./application/get-own-menu/get-own-menu.handler.js";
import { GetStoreMenu } from "./application/get-store-menu/get-store-menu.handler.js";
import { GetOwnStore } from "./application/get-own-store/get-own-store.handler.js";
import { ListStores } from "./application/list-stores/list-stores.handler.js";
import { PriceSelection } from "./application/price-selection/price-selection.handler.js";
import { PauseStore } from "./application/pause-store/pause-store.handler.js";
import { PublishStore } from "./application/publish-store/publish-store.handler.js";
import { SetProductAvailability } from "./application/set-product-availability/set-product-availability.handler.js";
import { SetStoreSchedule } from "./application/set-store-schedule/set-store-schedule.handler.js";
import { UpsertCategory } from "./application/upsert-category/upsert-category.handler.js";
import { UpsertProduct } from "./application/upsert-product/upsert-product.handler.js";
import { UpsertStore } from "./application/upsert-store/upsert-store.handler.js";
import { CATALOG_API, type CatalogApi } from "./catalog.api.js";
import { DELIVERY_FEE_QUOTER, type DeliveryFeeQuoter } from "./domain/ports/delivery-fee-quoter.js";
import { MENU_REPOSITORY, type MenuRepository } from "./domain/ports/menu.repository.js";
import { STORE_REPOSITORY, type StoreRepository } from "./domain/ports/store.repository.js";
import type { StoreId } from "./domain/store.js";
import { RestaurantRules } from "./domain/vertical/restaurant.rules.js";
import { VerticalRulesRegistry } from "./domain/vertical/vertical-rules.registry.js";
import { CoverageApiFeeQuoter } from "./infrastructure/coverage/coverage-api.fee-quoter.js";
import { MerchantMenuController } from "./infrastructure/http/merchant-menu.controller.js";
import { MerchantStoreController } from "./infrastructure/http/merchant-store.controller.js";
import { PublicCatalogController } from "./infrastructure/http/public-catalog.controller.js";
import { DrizzleMenuRepository } from "./infrastructure/persistence/drizzle-menu.repository.js";
import { DrizzleStoreRepository } from "./infrastructure/persistence/drizzle-store.repository.js";

@Module({
  imports: [CoverageModule],
  controllers: [MerchantStoreController, MerchantMenuController, PublicCatalogController],
  providers: [
    { provide: STORE_REPOSITORY, inject: [DbExecutor], useFactory: (executor: DbExecutor) => new DrizzleStoreRepository(executor) },
    { provide: GetOwnStore, inject: [STORE_REPOSITORY], useFactory: (stores: StoreRepository) => new GetOwnStore(stores) },
    {
      provide: UpsertStore,
      inject: [STORE_REPOSITORY],
      useFactory: (stores: StoreRepository) => new UpsertStore(stores, () => uuidv7() as StoreId),
    },
    {
      provide: SetStoreSchedule,
      inject: [GetOwnStore, STORE_REPOSITORY],
      useFactory: (own: GetOwnStore, stores: StoreRepository) => new SetStoreSchedule(own, stores),
    },
    {
      provide: PublishStore,
      inject: [GetOwnStore, STORE_REPOSITORY],
      useFactory: (own: GetOwnStore, stores: StoreRepository) => new PublishStore(own, stores),
    },
    {
      provide: PauseStore,
      inject: [GetOwnStore, STORE_REPOSITORY],
      useFactory: (own: GetOwnStore, stores: StoreRepository) => new PauseStore(own, stores, () => new Date()),
    },
    { provide: MENU_REPOSITORY, inject: [DbExecutor], useFactory: (executor: DbExecutor) => new DrizzleMenuRepository(executor) },
    // Un rubro nuevo = una clase nueva en esta lista (regla 8).
    { provide: VerticalRulesRegistry, useFactory: () => new VerticalRulesRegistry([new RestaurantRules()]) },
    {
      provide: GetOwnMenu,
      inject: [GetOwnStore, MENU_REPOSITORY],
      useFactory: (own: GetOwnStore, menu: MenuRepository) => new GetOwnMenu(own, menu),
    },
    {
      provide: UpsertCategory,
      inject: [UNIT_OF_WORK, GetOwnStore, MENU_REPOSITORY],
      useFactory: (uow: UnitOfWork, own: GetOwnStore, menu: MenuRepository) => new UpsertCategory(uow, own, menu),
    },
    {
      provide: UpsertProduct,
      inject: [UNIT_OF_WORK, GetOwnStore, MENU_REPOSITORY, VerticalRulesRegistry],
      useFactory: (uow: UnitOfWork, own: GetOwnStore, menu: MenuRepository, rules: VerticalRulesRegistry) =>
        new UpsertProduct(uow, own, menu, rules),
    },
    {
      provide: SetProductAvailability,
      inject: [UNIT_OF_WORK, GetOwnStore, MENU_REPOSITORY],
      useFactory: (uow: UnitOfWork, own: GetOwnStore, menu: MenuRepository) => new SetProductAvailability(uow, own, menu),
    },
    {
      provide: ArchiveProduct,
      inject: [UNIT_OF_WORK, GetOwnStore, MENU_REPOSITORY],
      useFactory: (uow: UnitOfWork, own: GetOwnStore, menu: MenuRepository) => new ArchiveProduct(uow, own, menu, () => new Date()),
    },
    { provide: DELIVERY_FEE_QUOTER, inject: [COVERAGE_API], useFactory: (coverage: CoverageApi) => new CoverageApiFeeQuoter(coverage) },
    {
      provide: ListStores,
      inject: [STORE_REPOSITORY, DELIVERY_FEE_QUOTER],
      useFactory: (stores: StoreRepository, fees: DeliveryFeeQuoter) => new ListStores(stores, fees, () => new Date()),
    },
    {
      provide: GetStoreMenu,
      inject: [STORE_REPOSITORY, MENU_REPOSITORY],
      useFactory: (stores: StoreRepository, menu: MenuRepository) => new GetStoreMenu(stores, menu),
    },
    {
      provide: PriceSelection,
      inject: [STORE_REPOSITORY, MENU_REPOSITORY],
      useFactory: (stores: StoreRepository, menu: MenuRepository) => new PriceSelection(stores, menu),
    },
    {
      provide: CATALOG_API,
      inject: [PriceSelection, GetOwnStore, STORE_REPOSITORY],
      useFactory: (price: PriceSelection, own: GetOwnStore, stores: StoreRepository): CatalogApi => ({
        priceSelection: (storeId, lines, now) => price.execute(storeId, lines, now),
        storeIdOfOwner: async (accountId) => {
          const store = await own.execute(accountId as AccountId);
          return store.ok ? store.value.id : null;
        },
        storeLocation: async (storeId) => (await stores.findById(storeId as StoreId))?.location ?? null,
      }),
    },
  ],
  exports: [CATALOG_API],
})
export class CatalogModule {}
