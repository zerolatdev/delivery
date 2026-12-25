import { sql } from "drizzle-orm";
import { v7 as uuidv7 } from "uuid";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DrizzlePositionStore } from "../src/modules/dispatch/infrastructure/persistence/drizzle-position.store.js";
import { DrizzleOrderRepository } from "../src/modules/orders/infrastructure/persistence/drizzle-order.repository.js";
import type { Db } from "../src/platform/db/index.js";
import { DbExecutor } from "../src/platform/db/unit-of-work.js";
import { DrizzleOutboxWriter } from "../src/platform/outbox/outbox-writer.js";
import { planOf } from "./explain.js";
import { createTestDb } from "./test-db.js";

// Con volumen, estas consultas se repiten en cada sondeo: deben leer del índice ya ordenado.
describe("planes de las consultas más frecuentes", () => {
  let db: Db;
  let close: () => Promise<void>;
  const customerId = uuidv7();

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    // Datos sintéticos: sin FK ni triggers, solo importan el volumen y la distribución.
    await db.execute(sql`set session_replication_role = replica`);
    await db.execute(sql`insert into dispatch.courier_positions (courier_id, recorded_at, received_at, delivery_id, location, accuracy_m)
      select md5('c' || i % 20)::uuid, now() - i * interval '1 second', now(), md5('d' || i % 100)::uuid,
        extensions.ST_GeogFromText('SRID=4326;POINT(-79.13 -4.86)'), 5 from generate_series(1, 5000) i`);
    await db.execute(sql`insert into orders.orders (id, customer_id, store_id, store_name, vertical, status, seq, payment_method,
        subtotal_cents, delivery_fee_cents, service_fee_cents, discount_cents, total_cents, delivery_address, delivery_point,
        idempotency_key, request_hash, created_at)
      select gen_random_uuid(), case when i % 40 = 0 then ${customerId}::uuid else md5('u' || i % 200)::uuid end, md5('s' || i % 10)::uuid,
        'Local', 'restaurant', 'DELIVERED', 1, 'cash', 500, 100, 0, 0, 600, '{}', extensions.ST_GeogFromText('SRID=4326;POINT(-79.13 -4.86)'),
        i::text, 'h', now() - i * interval '1 minute' from generate_series(1, 4000) i`);
    await db.execute(sql`analyze dispatch.courier_positions`);
    await db.execute(sql`analyze orders.orders`);
  });
  afterAll(() => close());

  it("la última posición de una entrega sale de su propio índice, sin ordenar", async () => {
    const plan = await planOf(db, (d) => new DrizzlePositionStore(new DbExecutor(d)).latestFor(uuidv7()));
    expect(plan.indexes).toEqual(["courier_positions_delivery_idx"]);
    expect(plan.nodes).not.toContain("Sort");
  });

  it("el historial del cliente sale ordenado del índice", async () => {
    const plan = await planOf(db, (d) => {
      const executor = new DbExecutor(d);
      return new DrizzleOrderRepository(executor, new DrizzleOutboxWriter(executor)).listSummaries({ by: { customerId }, limit: 21 });
    });
    expect(plan.indexes).toContain("orders_customer_created_idx");
    expect(plan.nodes).not.toContain("Sort");
    expect(plan.nodes).not.toContain("Incremental Sort");
  });
});
