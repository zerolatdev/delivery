import type { AccountId } from "../../../shared-kernel/index.js";

/** Payload mínimo y sin datos personales: lo leen otros módulos vía outbox. */
export interface AccountDeleted {
  readonly type: "identity.account_deleted";
  readonly accountId: AccountId;
  readonly occurredAt: Date;
}

export type IdentityEvent = AccountDeleted;
