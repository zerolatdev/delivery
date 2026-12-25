import { randomUUID } from "node:crypto";
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createTestDb } from "../../../../../test/test-db.js";
import type { Db } from "../../../../platform/db/index.js";
import type { AccountId } from "../../../../shared-kernel/index.js";
import { DrizzleAccountReader } from "./drizzle-account-reader.js";
import { accountRoles, accounts } from "./identity.schema.js";

describe("DrizzleAccountReader (PGlite)", () => {
  let db: Db;
  let close: () => Promise<void>;
  let reader: DrizzleAccountReader;

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    reader = new DrizzleAccountReader(db);
  });
  afterAll(() => close());

  it("devuelve la cuenta con todos sus roles, ordenados", async () => {
    const id = randomUUID() as AccountId;
    await db.insert(accounts).values({ id, email: "ana@example.com", status: "active" });
    await db.insert(accountRoles).values([
      { accountId: id, role: "customer", status: "approved" },
      { accountId: id, role: "courier", status: "pending" },
    ]);

    expect(await reader.findById(id)).toEqual({
      id,
      email: "ana@example.com",
      status: "active",
      roles: [
        { role: "courier", status: "pending" },
        { role: "customer", status: "approved" },
      ],
    });
  });

  it("resuelve cuenta y roles en una sola consulta (corre en cada petición autenticada)", async () => {
    const id = randomUUID() as AccountId;
    await db.insert(accounts).values({ id, email: null, status: "active" });
    await db.insert(accountRoles).values({ accountId: id, role: "customer", status: "approved" });
    const spy = vi.spyOn((db as unknown as { $client: PGlite }).$client, "query");
    expect((await reader.findById(id))?.roles).toHaveLength(1);
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });

  it("devuelve la cuenta sin roles", async () => {
    const id = randomUUID() as AccountId;
    await db.insert(accounts).values({ id, email: null, status: "active" });
    expect(await reader.findById(id)).toEqual({ id, email: null, status: "active", roles: [] });
  });

  it("devuelve null si la cuenta no existe", async () => {
    expect(await reader.findById(randomUUID() as AccountId)).toBeNull();
  });

  it("la base rechaza un rol o un estado fuera del contrato", async () => {
    const id = randomUUID();
    await expect(db.insert(accounts).values({ id, email: null, status: "banned" as never })).rejects.toThrow();
    await db.insert(accounts).values({ id, email: null, status: "active" });
    await expect(
      db.insert(accountRoles).values({ accountId: id, role: "superuser" as never, status: "approved" }),
    ).rejects.toThrow();
  });

  it("dos cuentas eliminadas pueden tener email null, pero no repetir un email", async () => {
    await db.insert(accounts).values([
      { id: randomUUID(), email: null, status: "deleted" },
      { id: randomUUID(), email: null, status: "deleted" },
    ]);
    await db.insert(accounts).values({ id: randomUUID(), email: "dup@example.com", status: "active" });
    await expect(
      db.insert(accounts).values({ id: randomUUID(), email: "dup@example.com", status: "active" }),
    ).rejects.toThrow();
  });
});
