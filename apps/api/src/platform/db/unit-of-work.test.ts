import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDb } from "../../../test/test-db.js";
import { err, ok } from "../../shared-kernel/index.js";
import type { Db } from "./client.js";
import { isUniqueViolation } from "./pg-errors.js";
import { DbExecutor, DrizzleUnitOfWork } from "./unit-of-work.js";

describe("DrizzleUnitOfWork (PGlite)", () => {
  let db: Db;
  let close: () => Promise<void>;
  let uow: DrizzleUnitOfWork;
  let executor: DbExecutor;

  const insert = (name: string) => executor.get().execute(sql`insert into uow_probe (name) values (${name})`);
  const names = async () =>
    (await db.execute<{ name: string }>(sql`select name from uow_probe order by name`)).rows.map((r: { name: string }) => r.name);

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    await db.execute(sql`create table uow_probe (name text constraint uow_probe_name_uq unique)`);
    uow = new DrizzleUnitOfWork(db);
    executor = new DbExecutor(db);
  });
  beforeEach(() => db.execute(sql`delete from uow_probe`));
  afterAll(() => close());

  it("commit cuando el trabajo devuelve ok", async () => {
    const result = await uow.run(async () => {
      await insert("a");
      await insert("b");
      return ok(2);
    });
    expect(result).toEqual(ok(2));
    expect(await names()).toEqual(["a", "b"]);
  });

  it("rollback cuando devuelve err, y el err llega al llamador", async () => {
    const result = await uow.run(async () => {
      await insert("a");
      return err("NOPE");
    });
    expect(result).toEqual(err("NOPE"));
    expect(await names()).toEqual([]);
  });

  it("rollback y relanza cuando el trabajo lanza", async () => {
    await expect(
      uow.run(async () => {
        await insert("a");
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    expect(await names()).toEqual([]);
  });

  it("anidado: el err interno deshace solo el savepoint", async () => {
    await uow.run(async () => {
      await insert("outer");
      await uow.run(async () => {
        await insert("inner");
        return err("inner failed");
      });
      return ok(undefined);
    });
    expect(await names()).toEqual(["outer"]);
  });

  it("requireTx falla fuera de una transacción y funciona dentro", async () => {
    expect(() => executor.requireTx()).toThrow(/transacción activa/);
    await uow.run(async () => {
      await executor.requireTx().execute(sql`insert into uow_probe (name) values ('tx')`);
      return ok(undefined);
    });
    expect(await names()).toEqual(["tx"]);
  });

  it("isUniqueViolation reconoce la constraint a través del error de Drizzle", async () => {
    await insert("dup");
    const error = await insert("dup").catch((e: unknown) => e);
    expect(isUniqueViolation(error)).toBe(true);
    expect(isUniqueViolation(error, "uow_probe_name_uq")).toBe(true);
    expect(isUniqueViolation(error, "otra_constraint")).toBe(false);
    expect(isUniqueViolation(new Error("x"))).toBe(false);
  });
});
