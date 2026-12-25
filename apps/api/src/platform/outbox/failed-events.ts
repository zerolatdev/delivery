import { and, asc, desc, eq, gt, isNotNull, isNull, or, sql } from "drizzle-orm";
import type { DbExecutor } from "../db/index.js";
import { outboxEvents as e } from "./outbox.schema.js";

const LIST_LIMIT = 100;

export interface FailedEventRow {
  readonly id: string;
  readonly type: string;
  readonly aggregateType: string;
  readonly aggregateId: string;
  readonly attempts: number;
  readonly lastError: string | null;
  readonly occurredAt: Date;
  readonly availableAt: Date;
  readonly deadAt: Date | null;
}

const unresolved = and(isNull(e.publishedAt), or(isNotNull(e.deadAt), gt(e.attempts, 0)));

/**
 * Eventos con error: verlos y devolverlos a la cola. Repetir uno es seguro: el inbox salta a los
 * suscriptores que ya lo procesaron. No se pueden borrar, porque pueden representar dinero.
 */
export class FailedEvents {
  constructor(
    private readonly executor: DbExecutor,
    private readonly now: () => Date,
  ) {}

  async list(): Promise<{ failedCount: number; retryingCount: number; events: FailedEventRow[] }> {
    const db = this.executor.get();
    const [counts] = await db
      .select({
        failed: sql<number>`(count(*) filter (where ${e.deadAt} is not null))::int`,
        retrying: sql<number>`(count(*) filter (where ${e.deadAt} is null))::int`,
      })
      .from(e)
      .where(unresolved);
    const events = await db
      .select({
        id: e.id,
        type: e.type,
        aggregateType: e.aggregateType,
        aggregateId: e.aggregateId,
        attempts: e.attempts,
        lastError: e.lastError,
        occurredAt: e.occurredAt,
        availableAt: e.availableAt,
        deadAt: e.deadAt,
      })
      .from(e)
      .where(unresolved)
      .orderBy(desc(isNotNull(e.deadAt)), asc(e.seq))
      .limit(LIST_LIMIT);
    return { failedCount: counts?.failed ?? 0, retryingCount: counts?.retrying ?? 0, events };
  }

  /** Lo intenta de nuevo ya, con todos sus intentos. 0 si ya se procesó; `null` si no existe. */
  async retry(id: string): Promise<number | null> {
    const requeued = await this.requeue(and(eq(e.id, id), unresolved));
    if (requeued > 0) return requeued;
    const [exists] = await this.executor.get().select({ id: e.id }).from(e).where(eq(e.id, id));
    return exists ? 0 : null;
  }

  /** Tras corregir una causa común: todos los que agotaron sus intentos. */
  retryAllFailed(): Promise<number> {
    return this.requeue(and(isNull(e.publishedAt), isNotNull(e.deadAt)));
  }

  /** `locked_until` no se toca: si el relay lo está procesando ahora, nadie más lo toma. */
  private async requeue(where: ReturnType<typeof and>): Promise<number> {
    const rows = await this.executor.get().update(e).set({ deadAt: null, attempts: 0, availableAt: this.now() }).where(where).returning({ id: e.id });
    return rows.length;
  }
}
