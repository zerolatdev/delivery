import { desc, eq } from "drizzle-orm";
import type { DbExecutor } from "../../../../platform/db/index.js";
import type { LatestPosition, PositionStore } from "../../domain/ports/position-store.js";
import type { PositionFix } from "../../domain/tracking/position-fix.js";
import { courierPositions } from "./dispatch.schema.js";

export class DrizzlePositionStore implements PositionStore {
  constructor(private readonly executor: DbExecutor) {}

  async record(courierId: string, deliveryId: string, fixes: readonly PositionFix[], receivedAt: Date): Promise<void> {
    await this.executor
      .get()
      .insert(courierPositions)
      .values(
        fixes.map((f) => ({
          courierId,
          recordedAt: f.recordedAt,
          receivedAt,
          deliveryId,
          location: f.point,
          accuracyM: f.accuracyM,
          speedMps: f.speedMps,
          headingDeg: f.headingDeg,
        })),
      )
      .onConflictDoNothing();
  }

  async latestFor(deliveryId: string): Promise<LatestPosition | null> {
    const [row] = await this.executor
      .get()
      .select({ point: courierPositions.location, recordedAt: courierPositions.recordedAt, receivedAt: courierPositions.receivedAt })
      .from(courierPositions)
      .where(eq(courierPositions.deliveryId, deliveryId))
      .orderBy(desc(courierPositions.recordedAt))
      .limit(1);
    return row ?? null;
  }
}
