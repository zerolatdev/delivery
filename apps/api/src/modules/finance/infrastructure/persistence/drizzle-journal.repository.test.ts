import { sql } from "drizzle-orm";
import { v7 as uuidv7 } from "uuid";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { journalEntryFixture, journalRepositoryContract, pickupLines } from "../../../../../test/contracts/journal-repository.contract.js";
import { InMemoryJournalRepository } from "../../../../../test/fakes/in-memory-journal.repository.js";
import { createTestDb } from "../../../../../test/test-db.js";
import type { Db } from "../../../../platform/db/index.js";
import { DbExecutor, DrizzleUnitOfWork } from "../../../../platform/db/unit-of-work.js";
import { err, ok } from "../../../../shared-kernel/index.js";
import type { JournalEntry } from "../../domain/journal-entry.js";
import { DrizzleJournalRepository } from "./drizzle-journal.repository.js";

let testDb: { db: Db; close(): Promise<void> };
let repo: DrizzleJournalRepository;
let uow: DrizzleUnitOfWork;

beforeAll(async () => {
  testDb = await createTestDb();
  repo = new DrizzleJournalRepository(new DbExecutor(testDb.db));
  uow = new DrizzleUnitOfWork(testDb.db);
});
afterAll(() => testDb.close());

const append = async (entry: JournalEntry) => {
  const result = await uow.run(async () => ok(await repo.append(entry)));
  if (!result.ok) throw new Error("la transacción no se confirmó");
  return result.value;
};

/** Drizzle envuelve el error del driver: el mensaje de Postgres está en `cause`. */
async function pgError(query: Promise<unknown>): Promise<string> {
  try {
    await query;
    return "sin error";
  } catch (e) {
    return String((e as { cause?: { message?: string } }).cause?.message ?? e);
  }
}

journalRepositoryContract("InMemoryJournalRepository", async () => new InMemoryJournalRepository());
journalRepositoryContract("DrizzleJournalRepository (PGlite)", async () => ({
  append,
  courierBalance: (id) => repo.courierBalance(id),
  courierOfEntry: (key) => repo.courierOfEntry(key),
  courierMovements: (id, limit) => repo.courierMovements(id, limit),
  openCourierBalances: () => repo.openCourierBalances(),
  lockCourier: (id) => repo.lockCourier(id),
  findCourierLine: (key) => repo.findCourierLine(key),
}));

describe("DrizzleJournalRepository: garantías de la base", () => {
  beforeAll(() => append(journalEntryFixture(pickupLines(uuidv7()))));

  it.each([
    ["UPDATE en journal_entries", sql`update finance.journal_entries set note = 'x'`],
    ["DELETE en journal_entries", sql`delete from finance.journal_entries`],
    ["UPDATE en journal_lines", sql`update finance.journal_lines set amount_cents = 1`],
    ["DELETE en journal_lines", sql`delete from finance.journal_lines`],
    ["TRUNCATE en journal_lines", sql`truncate finance.journal_lines`],
  ])("rechaza %s (solo inserción)", async (_name, statement) => {
    expect(await pgError(testDb.db.execute(statement))).toMatch(/solo inserción/);
  });

  it("rechaza al confirmar una línea que descuadra el asiento", async () => {
    const insert = testDb.db.execute(sql`insert into finance.journal_lines (id, entry_id, account_id, direction, amount_cents)
      select ${uuidv7()}::uuid, entry_id, account_id, 'debit', 5 from finance.journal_lines limit 1`);
    expect(await pgError(insert)).toMatch(/descuadrado/);
  });

  it("si la transacción se deshace no queda el asiento", async () => {
    const courier = uuidv7();
    await uow.run(async () => {
      await repo.append(journalEntryFixture(pickupLines(courier)));
      return err("fallo posterior");
    });
    expect((await repo.courierBalance(courier)).side).toBe("settled");
  });

  it("exige una transacción activa para escribir", async () => {
    await expect(repo.append(journalEntryFixture(pickupLines(uuidv7())))).rejects.toThrow(/transacción activa/);
  });
});
