import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDb } from "../../../test/test-db.js";
import { type DomainEvent, err, ok } from "../../shared-kernel/index.js";
import type { Db } from "../db/client.js";
import { DbExecutor, DrizzleUnitOfWork } from "../db/unit-of-work.js";
import { runWithRequestId } from "../logger/index.js";
import { DrizzleOutboxWriter } from "./outbox-writer.js";

const event = (over: Partial<DomainEvent> = {}): DomainEvent => ({
  type: "identity.account_deleted",
  version: 1,
  aggregateType: "account",
  aggregateId: "0b7e3f0a-0000-4000-8000-000000000001",
  occurredAt: new Date("2026-12-03T12:00:00Z"),
  payload: { accountId: "0b7e3f0a-0000-4000-8000-000000000001" },
  ...over,
});

type Row = {
  id: string;
  seq: string;
  type: string;
  payload: unknown;
  correlation_id: string | null;
  published_at: string | null;
};

describe("DrizzleOutboxWriter (PGlite)", () => {
  let db: Db;
  let close: () => Promise<void>;
  let uow: DrizzleUnitOfWork;
  let writer: DrizzleOutboxWriter;

  const rows = async () =>
    (await db.execute<Row>(sql`select id, seq, type, payload, correlation_id, published_at from platform.outbox_events order by seq`)).rows;

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    uow = new DrizzleUnitOfWork(db);
    writer = new DrizzleOutboxWriter(new DbExecutor(db));
  });
  beforeEach(() => db.execute(sql`delete from platform.outbox_events`));
  afterAll(() => close());

  it("falla fuera de una transacción", async () => {
    await expect(writer.append([event()])).rejects.toThrow(/transacción activa/);
    expect(await rows()).toEqual([]);
  });

  it("inserta en orden dentro de la transacción, pendiente de publicar", async () => {
    await uow.run(async () => {
      await writer.append([event(), event({ type: "identity.account_suspended" })]);
      return ok(undefined);
    });
    const saved = await rows();
    expect(saved.map((r: Row) => r.type)).toEqual(["identity.account_deleted", "identity.account_suspended"]);
    expect(saved[0]?.payload).toEqual({ accountId: "0b7e3f0a-0000-4000-8000-000000000001" });
    expect(saved.every((r: Row) => r.published_at === null)).toBe(true);
    expect(new Set(saved.map((r: Row) => r.id)).size).toBe(2);
  });

  it("el rollback del cambio de negocio no deja el evento", async () => {
    const result = await uow.run(async () => {
      await writer.append([event()]);
      return err("NOPE");
    });
    expect(result).toEqual(err("NOPE"));
    expect(await rows()).toEqual([]);
  });

  it("toma el requestId como correlationId", async () => {
    await runWithRequestId("req-123", () =>
      uow.run(async () => {
        await writer.append([event()]);
        return ok(undefined);
      }),
    );
    expect((await rows())[0]?.correlation_id).toBe("req-123");
  });

  it("rechaza un tipo con formato inválido en código y en la base", async () => {
    await expect(
      uow.run(async () => {
        await writer.append([event({ type: "Identity.AccountDeleted" as DomainEvent["type"] })]);
        return ok(undefined);
      }),
    ).rejects.toThrow(/Tipo de evento inválido/);

    const viaDb = await db
      .execute(
        sql`insert into platform.outbox_events (id, type, aggregate_type, aggregate_id, payload, occurred_at)
            values (gen_random_uuid(), 'sin-punto', 'account', 'x', '{}', now())`,
      )
      .catch((e: unknown) => e);
    expect(viaDb).toBeInstanceOf(Error);
    expect(await rows()).toEqual([]);
  });
});
