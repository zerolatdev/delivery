import type { PositionStore } from "../../domain/ports/position-store.js";

/**
 * Retención LOPDP (minimización): las ubicaciones del repartidor se guardan 30 días para atender
 * reclamos y después se borran. El plazo va en la política de privacidad del repartidor.
 */
export const POSITION_RETENTION_DAYS = 30;
const BATCH = 5_000;

export class PurgeOldPositions {
  constructor(private readonly positions: PositionStore) {}

  async runOnce(now: Date): Promise<number> {
    const cutoff = new Date(now.getTime() - POSITION_RETENTION_DAYS * 86_400_000);
    let total = 0;
    for (;;) {
      const deleted = await this.positions.purgeOlderThan(cutoff, BATCH);
      total += deleted;
      if (deleted < BATCH) return total;
    }
  }
}
