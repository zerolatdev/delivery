import { Module } from "@nestjs/common";
import { v7 as uuidv7 } from "uuid";
import { DbExecutor } from "../../platform/db/index.js";
import { GetOwnStore } from "./application/get-own-store/get-own-store.handler.js";
import { PauseStore } from "./application/pause-store/pause-store.handler.js";
import { PublishStore } from "./application/publish-store/publish-store.handler.js";
import { SetStoreSchedule } from "./application/set-store-schedule/set-store-schedule.handler.js";
import { UpsertStore } from "./application/upsert-store/upsert-store.handler.js";
import { STORE_REPOSITORY, type StoreRepository } from "./domain/ports/store.repository.js";
import type { StoreId } from "./domain/store.js";
import { MerchantStoreController } from "./infrastructure/http/merchant-store.controller.js";
import { DrizzleStoreRepository } from "./infrastructure/persistence/drizzle-store.repository.js";

@Module({
  controllers: [MerchantStoreController],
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
  ],
})
export class CatalogModule {}
