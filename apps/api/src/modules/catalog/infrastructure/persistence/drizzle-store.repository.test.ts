import { afterAll } from "vitest";
import { storeRepositoryContract } from "../../../../../test/contracts/store-repository.contract.js";
import { InMemoryStoreRepository } from "../../../../../test/fakes/in-memory-store.repository.js";
import { createTestDb } from "../../../../../test/test-db.js";
import { DbExecutor } from "../../../../platform/db/index.js";
import { DrizzleStoreRepository } from "./drizzle-store.repository.js";

let close = async () => {};
afterAll(() => close());

storeRepositoryContract("InMemoryStoreRepository", async () => new InMemoryStoreRepository());

storeRepositoryContract("DrizzleStoreRepository (PGlite + PostGIS)", async () => {
  const testDb = await createTestDb();
  close = testDb.close;
  return new DrizzleStoreRepository(new DbExecutor(testDb.db));
});
