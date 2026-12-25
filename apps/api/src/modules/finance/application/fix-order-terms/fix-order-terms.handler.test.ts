import { sql } from "drizzle-orm";
import { v7 as uuidv7 } from "uuid";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb } from "../../../../../test/test-db.js";
import type { Db } from "../../../../platform/db/index.js";
import { DbExecutor } from "../../../../platform/db/unit-of-work.js";
import { Money } from "../../../../shared-kernel/index.js";
import { DrizzleCommissionRates } from "../../infrastructure/persistence/drizzle-commission-rates.js";
import { DrizzleOrderTermsRepository } from "../../infrastructure/persistence/drizzle-order-terms.repository.js";
import { FixOrderTerms } from "./fix-order-terms.handler.js";

const usd = (cents: number) => {
  const result = Money.fromCents(cents);
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
};
const now = new Date("2027-01-10T17:00:00.000Z");

describe("FixOrderTerms (PGlite)", () => {
  let db: Db;
  let close: () => Promise<void>;
  let fix: FixOrderTerms;

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    const executor = new DbExecutor(db);
    fix = new FixOrderTerms(new DrizzleOrderTermsRepository(executor), new DrizzleCommissionRates(executor), () => now);
  });
  afterAll(() => close());

  const order = (storeId: string = uuidv7()) => ({
    orderId: uuidv7(),
    storeId,
    subtotal: usd(1200),
    deliveryFee: usd(300),
    total: usd(1500),
  });
  const addRate = (storeId: string | null, bps: number, validFrom: string) =>
    db.execute(sql`insert into finance.commission_rates (id, store_id, rate_bps, valid_from)
      values (${uuidv7()}::uuid, ${storeId}::uuid, ${bps}, ${validFrom}::timestamptz)`);

  it("aplica la tasa general del 10 %", async () => {
    expect(await fix.execute(order())).toMatchObject({ commissionBps: 1000, commission: usd(120), merchantPayout: usd(1080) });
  });

  it("la tasa propia del comercio gana a la general, y la más reciente a la anterior", async () => {
    const storeId = uuidv7();
    await addRate(storeId, 800, "2027-01-01T00:00:00Z");
    await addRate(storeId, 500, "2027-01-05T00:00:00Z");
    expect(await fix.execute(order(storeId))).toMatchObject({ commissionBps: 500, merchantPayout: usd(1140) });
  });

  it("ignora una tasa que aún no está vigente", async () => {
    const storeId = uuidv7();
    await addRate(storeId, 500, "2027-02-01T00:00:00Z");
    expect((await fix.execute(order(storeId))).commissionBps).toBe(1000);
  });

  it("repetir la llamada devuelve lo fijado aunque la tasa haya cambiado", async () => {
    const input = order();
    const first = await fix.execute(input);
    await addRate(input.storeId, 2000, "2027-01-02T00:00:00Z");
    expect(await fix.execute(input)).toEqual(first);
  });

  it("no fija nada si el total no es comida más envío", async () => {
    const input = { ...order(), total: usd(1400) };
    await expect(fix.execute(input)).rejects.toThrow(/no cuadra/);
    const rows = await db.execute(sql`select 1 from finance.order_terms where order_id = ${input.orderId}`);
    expect((rows as unknown as { rows: unknown[] }).rows).toEqual([]);
  });

  it.each(["finance.commission_rates", "finance.order_terms"])("%s es de solo inserción", async (table) => {
    const error = await db.execute(sql.raw(`delete from ${table}`)).then(
      () => null,
      (e: { cause?: { message?: string } }) => e.cause?.message,
    );
    expect(error).toMatch(/solo inserción/);
  });
});
