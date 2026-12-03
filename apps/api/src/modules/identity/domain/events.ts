import type { AccountId, DomainEvent } from "../../../shared-kernel/index.js";

/** Payload mínimo y sin datos personales: lo leen otros módulos vía outbox. */
export interface AccountDeleted {
  readonly type: "identity.account_deleted";
  readonly accountId: AccountId;
  readonly occurredAt: Date;
}

export type IdentityEvent = AccountDeleted;

/** Sobre del outbox. El payload v1 es el contrato público (ver public-events.ts). */
export function toDomainEvent(event: IdentityEvent): DomainEvent {
  return {
    type: event.type,
    version: 1,
    aggregateType: "account",
    aggregateId: event.accountId,
    occurredAt: event.occurredAt,
    payload: { accountId: event.accountId, occurredAt: event.occurredAt.toISOString() },
  };
}
