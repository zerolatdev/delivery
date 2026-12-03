import { eq } from "drizzle-orm";
import { v7 as uuidv7 } from "uuid";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDbClient } from "../../../../platform/db/client.js";
import { DbExecutor } from "../../../../platform/db/index.js";
import { DrizzleUnitOfWork } from "../../../../platform/db/unit-of-work.js";
import { type AccountId, GeoPoint } from "../../../../shared-kernel/index.js";
import type { AddressFields, AddressId } from "../../domain/address.js";
import { MAX_ADDRESSES_PER_ACCOUNT } from "../../domain/address-book.js";
import { addresses } from "../../infrastructure/persistence/customers.schema.js";
import { DrizzleAddressRepository } from "../../infrastructure/persistence/drizzle-address.repository.js";
import { CreateAddress } from "./create-address.handler.js";

// PGlite tiene una sola conexión y no puede mostrar carreras. Esta prueba corre solo contra un
// Postgres real con la migración 0010 aplicada: TEST_POSTGRES_URL=postgres://... pnpm test
const url = process.env.TEST_POSTGRES_URL;
const location = (() => {
  const r = GeoPoint.create(-4.8686, -79.1325);
  if (!r.ok) throw new Error("punto inválido");
  return r.value;
})();
const fields: AddressFields = { label: "Casa", location, reference: "Frente al parque" };

describe.skipIf(!url)("CreateAddress con requests simultáneos (Postgres real)", () => {
  const accountId = uuidv7() as AccountId;
  let client: ReturnType<typeof createDbClient>;
  let create: CreateAddress;

  beforeAll(() => {
    client = createDbClient(url as string);
    create = new CreateAddress({
      uow: new DrizzleUnitOfWork(client.db),
      addresses: new DrizzleAddressRepository(new DbExecutor(client.db)),
      coverage: { isInsideServiceArea: async () => true },
      newAddressId: () => uuidv7() as AddressId,
      now: () => new Date(),
    });
  });
  afterAll(async () => {
    await client.db.delete(addresses).where(eq(addresses.accountId, accountId));
    await client.close();
  });

  it("no pasa el límite ni deja dos predeterminadas", async () => {
    const extra = 5;
    const results = await Promise.all(
      Array.from({ length: MAX_ADDRESSES_PER_ACCOUNT + extra }, () => create.execute(accountId, uuidv7(), fields)),
    );
    expect(results.filter((r) => r.ok)).toHaveLength(MAX_ADDRESSES_PER_ACCOUNT);
    expect(results.filter((r) => !r.ok).map((r) => !r.ok && r.error.code)).toEqual(Array(extra).fill("ADDRESS_LIMIT_REACHED"));
    const rows = await client.db.select().from(addresses).where(eq(addresses.accountId, accountId));
    expect(rows.filter((r) => r.isDefault)).toHaveLength(1);
  });

  it("reintentos simultáneos con la misma clave crean una sola dirección", async () => {
    const other = uuidv7() as AccountId;
    const key = uuidv7();
    try {
      const results = await Promise.all(Array.from({ length: 5 }, () => create.execute(other, key, fields)));
      const ids = new Set(results.map((r) => (r.ok ? r.value.id : r.error.code)));
      expect(ids.size).toBe(1);
    } finally {
      await client.db.delete(addresses).where(eq(addresses.accountId, other));
    }
  });
});
