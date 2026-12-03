import { v7 as uuidv7 } from "uuid";
import type { DomainEvent } from "../../shared-kernel/index.js";
import { DbExecutor } from "../db/index.js";
import { currentRequestId } from "../logger/index.js";
import { outboxEvents } from "./outbox.schema.js";

export interface OutboxWriter {
  /** Debe llamarse dentro de UnitOfWork.run: el evento se confirma o se deshace con el cambio de negocio. */
  append(events: readonly DomainEvent[]): Promise<void>;
}

export const OUTBOX_WRITER = Symbol("OUTBOX_WRITER");

const EVENT_TYPE = /^[a-z_]+\.[a-z_]+$/;

export class DrizzleOutboxWriter implements OutboxWriter {
  constructor(private readonly executor: DbExecutor) {}

  async append(events: readonly DomainEvent[]): Promise<void> {
    const tx = this.executor.requireTx();
    if (events.length === 0) return;
    for (const event of events) {
      if (!EVENT_TYPE.test(event.type)) throw new Error(`Tipo de evento inválido: ${event.type}`);
    }
    const correlationId = currentRequestId() ?? null;
    await tx.insert(outboxEvents).values(
      events.map((event) => ({
        id: uuidv7(),
        type: event.type,
        version: event.version,
        aggregateType: event.aggregateType,
        aggregateId: event.aggregateId,
        payload: event.payload,
        correlationId,
        occurredAt: event.occurredAt,
      })),
    );
  }
}
