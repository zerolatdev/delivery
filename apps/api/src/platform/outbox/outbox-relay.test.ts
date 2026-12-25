import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestDb } from "../../../test/test-db.js";
import { type DomainEvent, ok } from "../../shared-kernel/index.js";
import type { Db } from "../db/client.js";
import { DbExecutor, DrizzleUnitOfWork } from "../db/unit-of-work.js";
import type { EventSubscriber, PublishedEvent } from "./event-subscriber.js";
import { DEFAULT_RELAY_CONFIG, OutboxRelay } from "./outbox-relay.js";
import { DrizzleOutboxWriter } from "./outbox-writer.js";

const event = (aggregateId: string, type: DomainEvent["type"] = "identity.account_deleted"): DomainEvent => ({
  type,
  version: 1,
  aggregateType: "account",
  aggregateId,
  occurredAt: new Date(),
  payload: { accountId: aggregateId },
});

type Row = { aggregate_id: string; attempts: number; published: boolean; dead: boolean; last_error: string | null };

describe("OutboxRelay (PGlite)", () => {
  let db: Db;
  let close: () => Promise<void>;
  let uow: DrizzleUnitOfWork;
  let executor: DbExecutor;
  let writer: DrizzleOutboxWriter;
  let now: Date;
  const logger = { warn: vi.fn(), error: vi.fn() };
  const seen: string[] = [];

  const recorder = (name = "test.on_account_deleted"): EventSubscriber => ({
    name,
    eventTypes: ["identity.account_deleted"],
    handle: async (e: PublishedEvent) => {
      seen.push(`${name}:${e.aggregateId}`);
    },
  });
  const failing = (message = "boom"): EventSubscriber => ({
    name: "test.on_account_deleted_failing",
    eventTypes: ["identity.account_deleted"],
    handle: async () => {
      throw new Error(message);
    },
  });

  const relay = (subscribers: EventSubscriber[], config = {}) =>
    new OutboxRelay({ executor, uow, subscribers, logger, now: () => now, config: { ...DEFAULT_RELAY_CONFIG, ...config } });
  const append = (...events: DomainEvent[]) =>
    uow.run(async () => {
      await writer.append(events);
      return ok(undefined);
    });
  const rows = async () =>
    (
      await db.execute<Row>(
        sql`select aggregate_id, attempts, published_at is not null as published, dead_at is not null as dead, last_error
            from platform.outbox_events order by seq`,
      )
    ).rows;
  const advance = (ms: number) => {
    now = new Date(now.getTime() + ms);
  };

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    uow = new DrizzleUnitOfWork(db);
    executor = new DbExecutor(db);
    writer = new DrizzleOutboxWriter(executor);
  });
  beforeEach(async () => {
    await db.execute(sql`truncate platform.outbox_events, platform.processed_events restart identity`);
    now = new Date(Date.now() + 1_000);
    seen.length = 0;
    logger.warn.mockClear();
    logger.error.mockClear();
  });
  afterAll(() => close());

  it("sin eventos es un no-op", async () => {
    expect(await relay([recorder()]).drainOnce()).toBe(0);
  });

  it("entrega en orden de seq, marca publicado y no republica", async () => {
    await append(event("a"), event("b"));
    await append(event("c"));
    const r = relay([recorder()]);
    expect(await r.drainOnce()).toBe(3);
    expect(seen).toEqual(["test.on_account_deleted:a", "test.on_account_deleted:b", "test.on_account_deleted:c"]);
    expect((await rows()).every((row: Row) => row.published)).toBe(true);
    expect(await r.drainOnce()).toBe(0);
    expect(seen).toHaveLength(3);
  });

  it("publica también eventos sin suscriptores", async () => {
    await append(event("a", "identity.account_suspended"));
    await relay([recorder()]).drainOnce();
    expect(seen).toEqual([]);
    expect((await rows())[0]?.published).toBe(true);
  });

  it("fallo → conserva la fila con backoff y la salta hasta su hora", async () => {
    await append(event("a"));
    const r = relay([failing()], { backoffBaseMs: 1_000 });
    await r.drainOnce();
    expect(await rows()).toEqual([{ aggregate_id: "a", attempts: 1, published: false, dead: false, last_error: "Error: boom" }]);
    expect(logger.warn).toHaveBeenCalledOnce();

    expect(await r.drainOnce()).toBe(0);
    advance(1_001);
    expect(await r.drainOnce()).toBe(1);
    expect((await rows())[0]?.attempts).toBe(2);
  });

  it("un fallo de base de datos no guarda los valores de la consulta", async () => {
    await append(event("a"));
    const query: EventSubscriber = {
      name: "test.query",
      eventTypes: ["identity.account_deleted"],
      handle: async () => {
        await executor.get().execute(sql`select ${"ana@example.com"}::text from no_existe`);
      },
    };
    await relay([query]).drainOnce();
    const { last_error } = (await rows())[0]!;
    expect(last_error).toContain("no_existe");
    expect(last_error).not.toContain("ana@example.com");
  });

  it("un evento fallido no bloquea a los demás", async () => {
    await append(event("a"), event("b"));
    const flaky: EventSubscriber = {
      name: "test.flaky",
      eventTypes: ["identity.account_deleted"],
      handle: async (e) => {
        if (e.aggregateId === "a") throw new Error("solo a");
      },
    };
    await relay([flaky]).drainOnce();
    expect((await rows()).map((r: Row) => r.published)).toEqual([false, true]);
  });

  it("descarta (dead_at) tras agotar los intentos y loguea error", async () => {
    await append(event("a"));
    const r = relay([failing()], { maxAttempts: 2, backoffBaseMs: 10 });
    await r.drainOnce();
    advance(1_000);
    await r.drainOnce();
    expect((await rows())[0]).toMatchObject({ attempts: 2, dead: true, published: false });
    expect(logger.error).toHaveBeenCalledOnce();
    advance(60_000);
    expect(await r.drainOnce()).toBe(0);
  });

  it("por defecto reintenta unos tres días antes de descartar, y avisa una vez al décimo fallo", async () => {
    await append(event("a"));
    const r = relay([failing()]);
    const start = now.getTime();
    let alertedAfterMs = 0;
    for (let i = 1; !(await rows())[0]!.dead; i++) {
      expect(await r.drainOnce()).toBe(1);
      if (i === 10) alertedAfterMs = now.getTime() - start;
      expect(logger.error).toHaveBeenCalledTimes(i < 10 ? 0 : i < 84 ? 1 : 2);
      if (i < 84) advance(60 * 60_000 < 1_000 * 2 ** (i - 1) ? 60 * 60_000 : 1_000 * 2 ** (i - 1));
    }
    expect((await rows())[0]!.attempts).toBe(84);
    expect(alertedAfterMs / 60_000).toBeCloseTo(8.5, 1);
    expect((now.getTime() - start) / 3_600_000).toBeCloseTo(72, 0);
  });

  it("el inbox evita repetir el efecto de un suscriptor que ya terminó", async () => {
    await append(event("a"));
    const r = relay([recorder("test.first"), failing()], { backoffBaseMs: 10 });
    await r.drainOnce();
    advance(1_000);
    await r.drainOnce();
    expect(seen).toEqual(["test.first:a"]);
  });

  it("un suscriptor que falla no impide que los siguientes reciban el evento", async () => {
    await append(event("a"));
    await relay([failing(), recorder("test.after")]).drainOnce();
    expect(seen).toEqual(["test.after:a"]);
    expect((await rows())[0]).toMatchObject({ attempts: 1, published: false });
  });

  it("un suscriptor que falla deshace también su marca del inbox", async () => {
    await append(event("a"));
    let fail = true;
    const once: EventSubscriber = {
      name: "test.retry",
      eventTypes: ["identity.account_deleted"],
      handle: async (e) => {
        if (fail) throw new Error("temporal");
        seen.push(e.aggregateId);
      },
    };
    const r = relay([once], { backoffBaseMs: 10 });
    await r.drainOnce();
    fail = false;
    advance(1_000);
    await r.drainOnce();
    expect(seen).toEqual(["a"]);
    expect((await rows())[0]?.published).toBe(true);
  });

  it("arrendamiento: una fila reclamada no se vuelve a reclamar hasta que vence", async () => {
    await append(event("a"));
    await db.execute(sql`update platform.outbox_events set locked_until = ${new Date(now.getTime() + 30_000).toISOString()}::timestamptz`);
    const r = relay([recorder()]);
    expect(await r.drainOnce()).toBe(0);
    advance(30_001);
    expect(await r.drainOnce()).toBe(1);
  });

  it("respeta el tamaño de lote", async () => {
    await append(event("a"), event("b"), event("c"));
    expect(await relay([recorder()], { batchSize: 2 }).drainOnce()).toBe(2);
  });

  it("warn cuando el pendiente más viejo supera el umbral", async () => {
    await append(event("a"));
    const r = relay([failing()], { staleAfterMs: 60_000 });
    await r.checkBacklog();
    expect(logger.warn).not.toHaveBeenCalled();
    advance(61_000);
    expect(await r.checkBacklog()).toBeGreaterThan(60_000);
    expect(logger.warn).toHaveBeenCalledWith(expect.objectContaining({ oldestPendingAgeMs: expect.any(Number) }), expect.any(String));
    // El relay consulta cada 2 s: el aviso se repite cada 5 min, no en cada vuelta.
    advance(2_000);
    await r.checkBacklog();
    expect(logger.warn).toHaveBeenCalledTimes(1);
    advance(5 * 60_000);
    await r.checkBacklog();
    expect(logger.warn).toHaveBeenCalledTimes(2);
  });

  it("start/stop: el bucle publica y se detiene limpio sin esperar el intervalo", async () => {
    await append(event("a"));
    now = new Date(Date.now() + 1_000);
    const r = relay([recorder()], { pollIntervalMs: 60_000 });
    r.start();
    await vi.waitFor(() => expect(seen).toEqual(["test.on_account_deleted:a"]));
    const started = Date.now();
    await r.stop();
    expect(Date.now() - started).toBeLessThan(5_000);
  });
});
