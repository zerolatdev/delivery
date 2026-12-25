import { DrizzleQueryError } from "drizzle-orm/errors";
import { and, asc, inArray, isNull, lt, lte, min, or } from "drizzle-orm";
import { ok } from "../../shared-kernel/index.js";
import type { DbExecutor, UnitOfWork } from "../db/index.js";
import type { EventSubscriber, PublishedEvent } from "./event-subscriber.js";
import { outboxEvents, processedEvents } from "./outbox.schema.js";

export interface RelayConfig {
  readonly batchSize: number;
  readonly pollIntervalMs: number;
  readonly maxAttempts: number;
  readonly leaseMs: number;
  readonly backoffBaseMs: number;
  readonly backoffMaxMs: number;
  /** Edad del pendiente más viejo a partir de la cual se loguea warn ("relay detenido"). */
  readonly staleAfterMs: number;
  /** Cada cuánto se repite ese aviso mientras siga el atraso. */
  readonly staleWarnEveryMs: number;
  /** Fallos seguidos a partir de los cuales el log pasa de warn a error, una sola vez: ya no parece pasajero. */
  readonly alertAfterAttempts: number;
}

export const DEFAULT_RELAY_CONFIG: RelayConfig = {
  batchSize: 50,
  pollIntervalMs: 2_000,
  maxAttempts: 84,
  leaseMs: 30_000,
  backoffBaseMs: 1_000,
  backoffMaxMs: 60 * 60_000,
  staleAfterMs: 60_000,
  staleWarnEveryMs: 5 * 60_000,
  alertAfterAttempts: 10,
};

export interface RelayLogger {
  warn(obj: object, msg: string): void;
  error(obj: object, msg: string): void;
}

interface RelayDeps {
  readonly executor: DbExecutor;
  readonly uow: UnitOfWork;
  readonly subscribers: readonly EventSubscriber[];
  readonly logger: RelayLogger;
  readonly now: () => Date;
  readonly config: RelayConfig;
}

type OutboxRow = typeof outboxEvents.$inferSelect;

/** Publica los eventos del outbox a los suscriptores en proceso. Entrega "al menos una vez". */
export class OutboxRelay {
  private running = false;
  private lastStaleWarnAt = Number.NEGATIVE_INFINITY;
  private wake: (() => void) | null = null;
  private loop: Promise<void> | null = null;

  constructor(private readonly deps: RelayDeps) {}

  /** Procesa un lote. Público y determinista: las pruebas lo llaman sin timers. Devuelve cuántos reclamó. */
  async drainOnce(): Promise<number> {
    const claimed = await this.claim();
    for (const row of claimed) await this.deliver(row);
    return claimed.length;
  }

  /** Edad en ms del evento pendiente más viejo; warn si supera el umbral. */
  async checkBacklog(): Promise<number> {
    const [row] = await this.deps.executor.get()
      .select({ oldest: min(outboxEvents.occurredAt) })
      .from(outboxEvents)
      .where(and(isNull(outboxEvents.publishedAt), isNull(outboxEvents.deadAt)));
    const now = this.deps.now().getTime();
    const age = row?.oldest ? now - new Date(row.oldest).getTime() : 0;
    const { staleAfterMs, staleWarnEveryMs } = this.deps.config;
    if (age > staleAfterMs && now - this.lastStaleWarnAt >= staleWarnEveryMs) {
      this.lastStaleWarnAt = now;
      this.deps.logger.warn({ oldestPendingAgeMs: age }, "outbox: eventos pendientes sin publicar");
    }
    return age;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.loop = this.run();
  }

  async stop(): Promise<void> {
    this.running = false;
    this.wake?.();
    await this.loop;
  }

  private async run(): Promise<void> {
    while (this.running) {
      let claimed = 0;
      try {
        claimed = await this.drainOnce();
        await this.checkBacklog();
      } catch (error) {
        this.deps.logger.error({ err: describe(error) }, "outbox: falló un ciclo del relay");
      }
      // Lote lleno: hay atraso, repetir sin dormir.
      if (this.running && claimed < this.deps.config.batchSize) await this.sleep(this.deps.config.pollIntervalMs);
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => {
      const timer = setTimeout(done, ms);
      function done() {
        clearTimeout(timer);
        resolve();
      }
      this.wake = done;
    });
  }

  /** Arrendamiento corto: otro relay no toma estas filas hasta que venza locked_until. */
  private async claim(): Promise<OutboxRow[]> {
    const now = this.deps.now();
    const e = outboxEvents;
    const claimable = this.deps.executor.get()
      .select({ id: e.id })
      .from(e)
      .where(
        and(isNull(e.publishedAt), isNull(e.deadAt), lte(e.availableAt, now), or(isNull(e.lockedUntil), lt(e.lockedUntil, now))),
      )
      .orderBy(asc(e.seq))
      .limit(this.deps.config.batchSize)
      .for("update", { skipLocked: true });
    const rows = await this.deps.executor.get()
      .update(e)
      .set({ lockedUntil: new Date(now.getTime() + this.deps.config.leaseMs) })
      .where(inArray(e.id, claimable))
      .returning();
    return rows.sort((a, b) => (a.seq < b.seq ? -1 : a.seq > b.seq ? 1 : 0));
  }

  private async deliver(row: OutboxRow): Promise<void> {
    const event = toPublished(row);
    // Cada suscriptor es independiente: uno que falla (p. ej. Supabase caído) no impide que los demás
    // terminen (p. ej. borrar datos personales). En el reintento, el inbox salta a los que ya terminaron.
    let firstError: unknown = null;
    for (const subscriber of this.deps.subscribers) {
      if (!subscriber.eventTypes.includes(event.type)) continue;
      try {
        await this.handleOnce(subscriber, event);
      } catch (error) {
        firstError ??= error;
      }
    }
    if (firstError !== null) return this.fail(row, firstError);
    await this.deps.executor
      .get()
      .update(outboxEvents)
      .set({ publishedAt: this.deps.now(), lockedUntil: null })
      .where(inArray(outboxEvents.id, [row.id]));
  }

  /** Marca del inbox + efecto del suscriptor en la misma transacción: efecto "exactamente una vez". */
  private async handleOnce(subscriber: EventSubscriber, event: PublishedEvent): Promise<void> {
    await this.deps.uow.run(async () => {
      const inserted = await this.deps.executor.get()
        .insert(processedEvents)
        .values({ consumer: subscriber.name, eventId: event.id, processedAt: this.deps.now() })
        .onConflictDoNothing()
        .returning({ eventId: processedEvents.eventId });
      if (inserted.length > 0) await subscriber.handle(event);
      return ok(undefined);
    });
  }

  private async fail(row: OutboxRow, error: unknown): Promise<void> {
    const now = this.deps.now();
    const { backoffBaseMs, backoffMaxMs, maxAttempts, alertAfterAttempts } = this.deps.config;
    const attempts = row.attempts + 1;
    const dead = attempts >= maxAttempts;
    const delay = Math.min(backoffMaxMs, backoffBaseMs * 2 ** row.attempts);
    await this.deps.executor.get()
      .update(outboxEvents)
      .set({
        attempts,
        lastError: describe(error),
        availableAt: new Date(now.getTime() + delay),
        lockedUntil: null,
        deadAt: dead ? now : null,
      })
      .where(inArray(outboxEvents.id, [row.id]));
    const log = { eventId: row.id, type: row.type, attempts, err: describe(error) };
    if (dead) this.deps.logger.error(log, "outbox: evento descartado tras agotar reintentos");
    else if (attempts === alertAfterAttempts) this.deps.logger.error(log, "outbox: evento atascado, sigue reintentándose");
    else this.deps.logger.warn(log, "outbox: falló la entrega, se reintentará");
  }
}

function toPublished(row: OutboxRow): PublishedEvent {
  return {
    id: row.id,
    type: row.type as PublishedEvent["type"],
    version: row.version,
    aggregateType: row.aggregateType,
    aggregateId: row.aggregateId,
    occurredAt: row.occurredAt,
    payload: row.payload,
    correlationId: row.correlationId,
  };
}

/**
 * Solo nombre y mensaje, truncado: last_error no debe acumular datos personales. El error de Drizzle
 * incluye los valores de la consulta; el de Postgres que lo causó, no, y además dice qué falló.
 */
function describe(error: unknown): string {
  const source = error instanceof DrizzleQueryError ? (error.cause ?? new Error("falló una consulta")) : error;
  const text = source instanceof Error ? `${source.name}: ${source.message}` : "error desconocido";
  return text.slice(0, 300);
}
