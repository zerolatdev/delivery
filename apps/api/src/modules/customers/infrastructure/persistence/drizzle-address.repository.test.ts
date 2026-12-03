import { afterAll } from "vitest";
import { addressRepositoryContract } from "../../../../../test/contracts/address-repository.contract.js";
import { InMemoryAddressRepository } from "../../../../../test/fakes/in-memory-address.repository.js";
import { createTestDb } from "../../../../../test/test-db.js";
import { DbExecutor } from "../../../../platform/db/index.js";
import { DrizzleAddressRepository } from "./drizzle-address.repository.js";

let close = async () => {};
afterAll(() => close());

addressRepositoryContract("InMemoryAddressRepository", async () => new InMemoryAddressRepository());

addressRepositoryContract("DrizzleAddressRepository (PGlite + PostGIS)", async () => {
  const testDb = await createTestDb();
  close = testDb.close;
  return new DrizzleAddressRepository(new DbExecutor(testDb.db));
});
