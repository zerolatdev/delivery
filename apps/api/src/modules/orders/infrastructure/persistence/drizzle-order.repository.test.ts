import { asc, eq, sql } from "drizzle-orm";
import { v7 as uuidv7 } from "uuid";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { orderFixture, orderRepositoryContract } from "../../../../../test/contracts/order-repository.contract.js";
import { InMemoryOrderRepository } from "../../../../../test/fakes/in-memory-order.repository.js";
import { createDriverTestDb, createTestDb } from "../../../../../test/test-db.js";
import type { Db } from "../../../../platform/db/index.js";
import { DbExecutor, DrizzleUnitOfWork } from "../../../../platform/db/unit-of-work.js";
import { DrizzleOutboxWriter } from "../../../../platform/outbox/outbox-writer.js";
import { outboxEvents } from "../../../../platform/outbox/outbox.schema.js";
import { err } from "../../../../shared-kernel/index.js";
import type { OrderRepository } from "../../domain/ports/order.repository.js";
import { DrizzleOrderRepository } from "./drizzle-order.repository.js";

const closers: (() => Promise<void>)[] = [];

/** Drizzle envuelve el error del driver: el mensaje de Postgres está en `cause`. */
async function pgError(query: Promise<unknown>): Promise<string> {
  try {
    await query;
    return "sin error";
  } catch (e) {
    return String((e as { cause?: { message?: string } }).cause?.message ?? e);
  }
}
afterAll(async () => {
  for (const close of closers) await close();
});

function drizzleRepo(db: Db) {
  const executor = new DbExecutor(db);
  return { repo: new DrizzleOrderRepository(executor, new DrizzleOutboxWriter(executor)), uow: new DrizzleUnitOfWork(db) };
}

const outboxTypes = (db: Db) => async (orderId: string) =>
  (await db.select({ type: outboxEvents.type }).from(outboxEvents).where(eq(outboxEvents.aggregateId, orderId)).orderBy(asc(outboxEvents.seq))).map(
    (r) => r.type,
  );

orderRepositoryContract("InMemoryOrderRepository", async () => {
  const repo = new InMemoryOrderRepository();
  return {
    repo,
    outboxTypes: async (id) => repo.published.filter((e) => e.aggregateId === id).map((e) => e.type),
  };
});

orderRepositoryContract("DrizzleOrderRepository (PGlite + PostGIS)", () => drizzleHarness(createTestDb));
orderRepositoryContract("DrizzleOrderRepository (postgres.js, driver de producción)", () => drizzleHarness(createDriverTestDb));

async function drizzleHarness(createDb: typeof createTestDb) {
  const testDb = await createDb();
  closers.push(testDb.close);
  const { repo, uow } = drizzleRepo(testDb.db);
  // Las escrituras exigen transacción (como en los casos de uso); las lecturas no.
  const transactional: OrderRepository = {
    findById: (id) => repo.findById(id),
    findByPlacementKey: (c, k) => repo.findByPlacementKey(c, k),
    create: (order, placement) => uow.run(() => repo.create(order, placement)),
    save: (order, key) => uow.run(() => repo.save(order, key)),
    hasTransition: (id, key) => repo.hasTransition(id, key),
    timeline: (id) => repo.timeline(id),
    listSummaries: (f) => repo.listSummaries(f),
    findOverdueForResponse: (now, limit) => repo.findOverdueForResponse(now, limit),
  };
  return { repo: transactional, outboxTypes: outboxTypes(testDb.db) };
}

describe("DrizzleOrderRepository: garantías de la base", () => {
  let db: Db;
  let repo: DrizzleOrderRepository;
  let uow: DrizzleUnitOfWork;
  let orderId: string;

  beforeAll(async () => {
    const testDb = await createTestDb();
    db = testDb.db;
    closers.push(testDb.close);
    ({ repo, uow } = drizzleRepo(db));
    const order = orderFixture();
    orderId = order.state.id;
    await uow.run(() => repo.create(order, { key: uuidv7(), requestHash: "h" }));
  });

  it.each([
    ["UPDATE en order_events", sql`update orders.order_events set note = 'x'`],
    ["DELETE en order_events", sql`delete from orders.order_events`],
    ["TRUNCATE en order_events", sql`truncate orders.order_events`],
    ["UPDATE en order_lines", sql`update orders.order_lines set quantity = 3`],
    ["DELETE en order_lines", sql`delete from orders.order_lines`],
  ])("rechaza %s (solo inserción)", async (_name, statement) => {
    expect(await pgError(db.execute(statement))).toMatch(/solo inserción/);
  });

  it("rechaza un total que no cuadra con el desglose", async () => {
    const update = db.execute(sql`update orders.orders set total_cents = total_cents + 1 where id = ${orderId}`);
    expect(await pgError(update)).toMatch(/orders_total_ck/);
  });

  it("si la transacción se deshace no quedan pedido, eventos ni outbox", async () => {
    const order = orderFixture();
    await uow.run(async () => {
      await repo.create(order, { key: uuidv7(), requestHash: "h" });
      return err("fallo posterior");
    });
    expect(await repo.findById(order.state.id)).toBeNull();
    expect(await repo.timeline(order.state.id)).toEqual([]);
    expect(await outboxTypes(db)(order.state.id)).toEqual([]);
  });

  it("exige una transacción activa para escribir", async () => {
    await expect(repo.create(orderFixture(), { key: uuidv7(), requestHash: "h" })).rejects.toThrow(/transacción activa/);
  });
});
