import { sql } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { serviceAreaRepositoryContract } from "../../../../../test/contracts/service-area-repository.contract.js";
import { InMemoryServiceAreaRepository } from "../../../../../test/fakes/in-memory-service-area.repository.js";
import { createTestDb } from "../../../../../test/test-db.js";
import { DbExecutor } from "../../../../platform/db/index.js";
import { GeoPoint } from "../../../../shared-kernel/index.js";
import { serviceAreas } from "./coverage.schema.js";
import { boundaryToEwkt, DrizzleServiceAreaRepository } from "./drizzle-service-area.repository.js";
import { encodeFeePolicy } from "./fee-policy.codec.js";

const closers: (() => Promise<void>)[] = [];
afterAll(() => Promise.all(closers.map((close) => close())));

async function drizzleHarness() {
  const { db, close } = await createTestDb();
  closers.push(close);
  return { db, repository: new DrizzleServiceAreaRepository(new DbExecutor(db)) };
}

serviceAreaRepositoryContract("InMemoryServiceAreaRepository", async () => {
  const repository = new InMemoryServiceAreaRepository();
  return { repository, add: async (area, boundary, active) => repository.add(area, boundary, active) };
});

serviceAreaRepositoryContract("DrizzleServiceAreaRepository (PGlite + PostGIS)", async () => {
  const { db, repository } = await drizzleHarness();
  return {
    repository,
    add: async (area, boundary, active = true) => {
      await db.insert(serviceAreas).values({
        id: area.id,
        name: area.name,
        boundary: sql`extensions.ST_GeogFromText(${boundaryToEwkt(boundary)})`,
        active,
        feePolicy: encodeFeePolicy(area.feePolicy),
        detourFactor: String(area.detourFactor),
      });
    },
  };
});

describe("semilla provisional de Zumba", () => {
  it("cubre el parque central con tarifa plana", async () => {
    const { repository } = await drizzleHarness();
    const center = GeoPoint.create(-4.8686, -79.1325);
    if (!center.ok) throw new Error("punto inválido");
    const area = await repository.findActiveCovering(center.value);
    expect(area?.name).toBe("Zumba (provisional)");
    expect(area?.feePolicy.kind).toBe("flat");
  });
});
