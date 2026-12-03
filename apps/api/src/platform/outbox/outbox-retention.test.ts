import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDb } from "../../../test/test-db.js";
import type { Db } from "../db/client.js";
import { DbExecutor } from "../db/unit-of-work.js";
import { OutboxRetention } from "./outbox-retention.js";

const NOW = new Date("2026-12-03T12:00:00Z");
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString();

describe("OutboxRetention (PGlite)", () => {
  let db: Db;
  let close: () => Promise<void>;
  let retention: OutboxRetention;

  async function event(name: string, state: { publishedDaysAgo?: number; deadDaysAgo?: number }) {
    const published = state.publishedDaysAgo === undefined ? null : daysAgo(state.publishedDaysAgo);
    const dead = state.deadDaysAgo === undefined ? null : daysAgo(state.deadDaysAgo);
    const rows = await db.execute<{ id: string }>(
      sql`insert into platform.outbox_events (id, type, aggregate_type, aggregate_id, payload, occurred_at, published_at, dead_at)
          values (gen_random_uuid(), 'identity.account_deleted', 'account', ${name}, '{}', ${daysAgo(90)}::timestamptz,
                  ${published}::timestamptz, ${dead}::timestamptz)
          returning id`,
    );
    const id = rows.rows[0]!.id;
    await db.execute(sql`insert into platform.processed_events (consumer, event_id) values ('test.consumer', ${id})`);
    return id;
  }
  const remaining = async () =>
    (await db.execute<{ aggregate_id: string }>(sql`select aggregate_id from platform.outbox_events order by aggregate_id`)).rows.map(
      (r: { aggregate_id: string }) => r.aggregate_id,
    );
  const inbox = async () => Number((await db.execute<{ n: string }>(sql`select count(*) as n from platform.processed_events`)).rows[0]!.n);

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    retention = new OutboxRetention(new DbExecutor(db), 30, () => NOW);
  });
  beforeEach(() => db.execute(sql`truncate platform.outbox_events, platform.processed_events`));
  afterAll(() => close());

  it("borra los publicados hace más de 30 días y sus marcas; conserva recientes, pendientes y descartados", async () => {
    await event("old", { publishedDaysAgo: 31 });
    await event("recent", { publishedDaysAgo: 29 });
    await event("pending", {});
    await event("dead", { deadDaysAgo: 60 });

    expect(await retention.purgeOnce()).toBe(1);
    expect(await remaining()).toEqual(["dead", "pending", "recent"]);
    expect(await inbox()).toBe(3);
  });

  it("repetir la purga es un no-op", async () => {
    await event("old", { publishedDaysAgo: 40 });
    expect(await retention.purgeOnce()).toBe(1);
    expect(await retention.purgeOnce()).toBe(0);
  });
});
