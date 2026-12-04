import { eq } from "drizzle-orm";
import { v7 as uuidv7 } from "uuid";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb } from "../../../../../test/test-db.js";
import type { Db } from "../../../../platform/db/index.js";
import { DbExecutor } from "../../../../platform/db/unit-of-work.js";
import { GeoPoint } from "../../../../shared-kernel/index.js";
import { PurgeOldPositions } from "../../application/purge-old-positions/purge-old-positions.handler.js";
import type { PositionFix } from "../../domain/tracking/position-fix.js";
import { courierPositions, deliveries } from "./dispatch.schema.js";
import { DrizzlePositionStore } from "./drizzle-position.store.js";

const now = new Date("2026-12-04T15:00:00Z");
const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000);
const point = (() => {
  const p = GeoPoint.create(-4.8686, -79.1325);
  if (!p.ok) throw new Error();
  return p.value;
})();
const fix = (recordedAt: Date): PositionFix => ({ point, accuracyM: 10, recordedAt, speedMps: null, headingDeg: null });

describe("DrizzlePositionStore (PGlite + PostGIS)", () => {
  let db: Db;
  let close: () => Promise<void>;
  let store: DrizzlePositionStore;
  const courierId = uuidv7();
  const deliveryId = uuidv7();

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    store = new DrizzlePositionStore(new DbExecutor(db));
    await db.insert(deliveries).values({
      id: deliveryId,
      orderId: uuidv7(),
      customerId: uuidv7(),
      merchantName: "Local",
      pickupPoint: point,
      dropoffPoint: point,
      dropoffReference: "Frente al parque",
      cashToCollectCents: 0,
      status: "PICKED_UP",
      courierId,
      version: 3,
      openedAt: daysAgo(40),
      assignedAt: daysAgo(40),
      pickedUpAt: daysAgo(40),
    });
  });
  afterAll(() => close());

  it("la última lectura es la de hora de teléfono más reciente, no la última en llegar", async () => {
    await store.record(courierId, deliveryId, [fix(daysAgo(0.001)), fix(daysAgo(0.002))], now);
    expect((await store.latestFor(deliveryId))?.recordedAt).toEqual(daysAgo(0.001));
    expect(await store.latestFor(uuidv7())).toBeNull();
  });

  it("la retención borra en tramos solo lo de más de 30 días", async () => {
    await store.record(courierId, deliveryId, [fix(daysAgo(31)), fix(daysAgo(35)), fix(daysAgo(40)), fix(daysAgo(29))], now);
    const purge = new PurgeOldPositions(store);
    expect(await store.purgeOlderThan(daysAgo(30), 2)).toBe(2);
    expect(await purge.runOnce(now)).toBe(1);
    const left = await db.select({ at: courierPositions.recordedAt }).from(courierPositions).where(eq(courierPositions.courierId, courierId));
    expect(left.map((r) => r.at.getTime()).sort()).toEqual([daysAgo(29), daysAgo(0.002), daysAgo(0.001)].map((d) => d.getTime()));
  });
});
