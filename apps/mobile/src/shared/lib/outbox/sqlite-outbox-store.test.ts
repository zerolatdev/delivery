import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { expect, it } from "vitest";
import { outboxStoreContract } from "./outbox-store.contract";
import { createSqliteOutboxStore, type SqlDatabase } from "./sqlite-outbox-store";

/** SQLite real de Node con la forma de expo-sqlite: prueba el SQL sin el módulo nativo. */
function nodeDatabase(db = new DatabaseSync(":memory:")): SqlDatabase {
  return {
    execAsync: async (sql) => db.exec(sql),
    runAsync: async (sql, params) => db.prepare(sql).run(...(params as SQLInputValue[])),
    getAllAsync: async <T>(sql: string, params: unknown[]) => db.prepare(sql).all(...(params as SQLInputValue[])) as T[],
  };
}

outboxStoreContract("SQLite", async () => createSqliteOutboxStore(async () => nodeDatabase()));

it("al reabrir la app, lo guardado sigue ahí", async () => {
  const db = nodeDatabase();
  const entry = {
    id: "x",
    accountId: "a1",
    kind: "k",
    subjectId: "s",
    payload: null,
    createdAt: 1,
    attempts: 0,
    nextAttemptAt: 0,
    state: "pending" as const,
    lastError: null,
  };
  await createSqliteOutboxStore(async () => db).add(entry);
  expect(await createSqliteOutboxStore(async () => db).list("a1")).toEqual([entry]);
});

it("si la base no abre, el siguiente intento vuelve a abrirla", async () => {
  let fail = true;
  const store = createSqliteOutboxStore(async () => {
    if (fail) throw new Error("disco lleno");
    return nodeDatabase();
  });
  await expect(store.list("a1")).rejects.toThrow("disco lleno");
  fail = false;
  expect(await store.list("a1")).toEqual([]);
});
