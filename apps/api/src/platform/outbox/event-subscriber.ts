import type { DomainEvent } from "../../shared-kernel/index.js";

export interface PublishedEvent extends DomainEvent {
  /** Clave de idempotencia del consumidor. */
  readonly id: string;
  readonly correlationId: string | null;
}

export interface EventSubscriber {
  /** Estable: es la clave en platform.processed_events. Formato "modulo.on_hecho". */
  readonly name: string;
  readonly eventTypes: readonly string[];
  /** Corre dentro de una transacción ya abierta (UnitOfWork ambiente) junto con la marca del inbox. */
  handle(event: PublishedEvent): Promise<void>;
}

export const EVENT_SUBSCRIBERS = Symbol("EVENT_SUBSCRIBERS");
