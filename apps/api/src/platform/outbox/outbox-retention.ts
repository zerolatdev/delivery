import { and, inArray, isNotNull, lt } from "drizzle-orm";
import type { DbExecutor } from "../db/index.js";
import { outboxEvents, processedEvents } from "./outbox.schema.js";

const BATCH = 1_000;

/**
 * Purga del outbox: borra eventos publicados hace más de `retentionDays` y sus marcas del inbox.
 * Un evento publicado ya no se reentrega, así que su marca no protege nada. Los descartados (dead_at)
 * se conservan para investigarlos. Por lotes, para no mantener bloqueos largos.
 */
export class OutboxRetention {
  constructor(
    private readonly executor: DbExecutor,
    private readonly retentionDays: number,
    private readonly now: () => Date,
  ) {}

  async purgeOnce(): Promise<number> {
    const cutoff = new Date(this.now().getTime() - this.retentionDays * 24 * 60 * 60 * 1000);
    let total = 0;
    for (;;) {
      const purged = await this.purgeBatch(cutoff);
      total += purged;
      if (purged < BATCH) return total;
    }
  }

  private async purgeBatch(cutoff: Date): Promise<number> {
    const db = this.executor.get();
    const old = await db
      .select({ id: outboxEvents.id })
      .from(outboxEvents)
      .where(and(isNotNull(outboxEvents.publishedAt), lt(outboxEvents.publishedAt, cutoff)))
      .limit(BATCH);
    if (old.length === 0) return 0;
    const ids = old.map((r) => r.id);
    await db.delete(processedEvents).where(inArray(processedEvents.eventId, ids));
    await db.delete(outboxEvents).where(inArray(outboxEvents.id, ids));
    return ids.length;
  }
}
