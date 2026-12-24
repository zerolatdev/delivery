import type { OutboxEntry, OutboxPatch, OutboxStore } from "./outbox-store";

/** Lo mínimo de expo-sqlite que se usa; así el SQL se prueba en Node. */
export interface SqlDatabase {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, params: (string | number | null)[]): Promise<unknown>;
  getAllAsync<T>(sql: string, params: (string | number | null)[]): Promise<T[]>;
}

// `seq` da el orden de llegada: el reloj del teléfono puede retroceder.
const SCHEMA = `
  CREATE TABLE IF NOT EXISTS outbox (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    id TEXT NOT NULL UNIQUE,
    account_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    subject_id TEXT NOT NULL,
    payload TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    attempts INTEGER NOT NULL,
    next_attempt_at INTEGER NOT NULL,
    state TEXT NOT NULL,
    last_error TEXT
  );
`;

const PATCH_COLUMNS = { attempts: "attempts", nextAttemptAt: "next_attempt_at", state: "state", lastError: "last_error" } as const;

type Row = Omit<OutboxEntry, "payload"> & { payload: string };

export function createSqliteOutboxStore(open: () => Promise<SqlDatabase>): OutboxStore {
  let opening: Promise<SqlDatabase> | null = null;
  /** Abre al primer uso; si falla, el siguiente uso vuelve a intentarlo. */
  const database = () =>
    (opening ??= open()
      .then(async (db) => {
        await db.execAsync(SCHEMA);
        return db;
      })
      .catch((error: unknown) => {
        opening = null;
        throw error;
      }));

  return {
    async add(e) {
      await (await database()).runAsync(
        `INSERT INTO outbox (id, account_id, kind, subject_id, payload, created_at, attempts, next_attempt_at, state, last_error)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [e.id, e.accountId, e.kind, e.subjectId, JSON.stringify(e.payload), e.createdAt, e.attempts, e.nextAttemptAt, e.state, e.lastError],
      );
    },
    async list(accountId) {
      const rows = await (await database()).getAllAsync<Row>(
        `SELECT id, account_id AS accountId, kind, subject_id AS subjectId, payload, created_at AS createdAt, attempts,
                next_attempt_at AS nextAttemptAt, state, last_error AS lastError
         FROM outbox WHERE account_id = ? ORDER BY seq`,
        [accountId],
      );
      return rows.map((row) => ({ ...row, payload: JSON.parse(row.payload) as unknown }));
    },
    async update(id, patch) {
      const fields = (Object.keys(PATCH_COLUMNS) as (keyof OutboxPatch)[]).filter((f) => patch[f] !== undefined);
      if (fields.length === 0) return;
      const assignments = fields.map((f) => `${PATCH_COLUMNS[f]} = ?`).join(", ");
      await (await database()).runAsync(`UPDATE outbox SET ${assignments} WHERE id = ?`, [...fields.map((f) => patch[f] ?? null), id]);
    },
    async remove(id) {
      await (await database()).runAsync("DELETE FROM outbox WHERE id = ?", [id]);
    },
  };
}
