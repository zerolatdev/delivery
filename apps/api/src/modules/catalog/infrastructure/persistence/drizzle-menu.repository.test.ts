import { afterAll } from "vitest";
import { menuRepositoryContract } from "../../../../../test/contracts/menu-repository.contract.js";
import { storeFixture } from "../../../../../test/contracts/store-repository.contract.js";
import { InMemoryMenuRepository } from "../../../../../test/fakes/in-memory-menu.repository.js";
import { createTestDb } from "../../../../../test/test-db.js";
import { DbExecutor } from "../../../../platform/db/index.js";
import { DrizzleUnitOfWork } from "../../../../platform/db/unit-of-work.js";
import { ok } from "../../../../shared-kernel/index.js";
import { DrizzleMenuRepository } from "./drizzle-menu.repository.js";
import { DrizzleStoreRepository } from "./drizzle-store.repository.js";

let close = async () => {};
afterAll(() => close());

menuRepositoryContract("InMemoryMenuRepository", async () => ({
  repo: new InMemoryMenuRepository(),
  newStore: async () => storeFixture().id,
  inTx: (work) => work(),
}));

menuRepositoryContract("DrizzleMenuRepository (PGlite + PostGIS)", async () => {
  const testDb = await createTestDb();
  close = testDb.close;
  const executor = new DbExecutor(testDb.db);
  const stores = new DrizzleStoreRepository(executor);
  const uow = new DrizzleUnitOfWork(testDb.db);
  return {
    repo: new DrizzleMenuRepository(executor),
    newStore: async () => {
      const store = storeFixture();
      await stores.save(store);
      return store.id;
    },
    inTx: async (work) => {
      const result = await uow.run(async () => ok(await work()));
      if (!result.ok) throw new Error("inalcanzable");
      return result.value;
    },
  };
});
