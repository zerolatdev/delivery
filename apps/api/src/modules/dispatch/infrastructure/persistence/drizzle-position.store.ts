import type { DbExecutor } from "../../../../platform/db/index.js";
import type { PositionStore } from "../../domain/ports/position-store.js";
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
}
