import { afterAll } from "vitest";
import { addressRepositoryContract } from "../../../../../test/contracts/address-repository.contract.js";
import { InMemoryAddressRepository } from "../../../../../test/fakes/in-memory-address.repository.js";
import { createTestDb } from "../../../../../test/test-db.js";
import { ok } from "../../../../shared-kernel/index.js";
import { DbExecutor } from "../../../../platform/db/index.js";
import { DrizzleUnitOfWork } from "../../../../platform/db/unit-of-work.js";
import { DrizzleAddressRepository } from "./drizzle-address.repository.js";

let close = async () => {};
afterAll(() => close());

addressRepositoryContract("InMemoryAddressRepository", async () => ({ repo: new InMemoryAddressRepository(), inTx: (work) => work() }));

addressRepositoryContract("DrizzleAddressRepository (PGlite + PostGIS)", async () => {
  const testDb = await createTestDb();
  close = testDb.close;
  const uow = new DrizzleUnitOfWork(testDb.db);
  return {
    repo: new DrizzleAddressRepository(new DbExecutor(testDb.db)),
    inTx: async (work) => {
      const result = await uow.run(async () => ok(await work()));
      if (!result.ok) throw new Error("inalcanzable");
      return result.value;
    },
  };
});
