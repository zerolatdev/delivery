/**
 * `pending`: por enviar. `needs_attention`: el servidor la rechazó y la persona debe decidir
 * (reintentar o descartar). Una acción enviada se borra: no se guardan datos que ya no hacen falta.
 */
export type OutboxState = "pending" | "needs_attention";

export interface OutboxEntry {
  /** También es la Idempotency-Key: se crea en el toque y no cambia en los reintentos. */
  readonly id: string;
  /** Cuenta que hizo la acción: otra sesión en el mismo teléfono nunca la envía. */
  readonly accountId: string;
  readonly kind: string;
  /** Nada se adelanta a una acción previa del mismo sujeto (p. ej. la misma entrega). */
  readonly subjectId: string;
  readonly payload: unknown;
  readonly createdAt: number;
  readonly attempts: number;
  readonly nextAttemptAt: number;
  readonly state: OutboxState;
  /** Código de negocio del rechazo (p. ej. "CASH_AMOUNT_MISMATCH"), si lo hubo. */
  readonly lastError: string | null;
}

export type OutboxPatch = Partial<Pick<OutboxEntry, "attempts" | "nextAttemptAt" | "state" | "lastError">>;

/** Puerto: SQLite en el teléfono, memoria en pruebas. */
export interface OutboxStore {
  add(entry: OutboxEntry): Promise<void>;
  /** Las de la cuenta, en el orden en que se agregaron. */
  list(accountId: string): Promise<OutboxEntry[]>;
  update(id: string, patch: OutboxPatch): Promise<void>;
  remove(id: string): Promise<void>;
}
