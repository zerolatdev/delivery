import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { eq, sql } from "drizzle-orm";
import request from "supertest";
import { v7 as uuidv7 } from "uuid";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FakeAccessTokenVerifier } from "../../../../../test/fakes/fake-access-token-verifier.js";
import { FakeAuthProvider } from "../../../../../test/fakes/fake-auth-provider.js";
import { createTestDb } from "../../../../../test/test-db.js";
import { AppModule } from "../../../../app.module.js";
import { loadEnv } from "../../../../platform/config/env.js";
import { ENV } from "../../../../platform/config/index.js";
import { DB, type Db } from "../../../../platform/db/index.js";
import { OutboxRelay } from "../../../../platform/outbox/index.js";
import { AUTH_PROVIDER } from "../../../identity/domain/ports/auth-provider.js";
import { ACCESS_TOKEN_VERIFIER } from "../../../identity/domain/ports/access-token-verifier.js";
import { accountRoles, accounts } from "../../../identity/infrastructure/persistence/identity.schema.js";
import { addresses, customerProfiles } from "../persistence/customers.schema.js";

const env = loadEnv({
  DATABASE_URL: "postgresql://u:p@localhost:5432/postgres",
  SUPABASE_URL: "https://abc.supabase.co",
  SUPABASE_SECRET_KEY: "sb_secret_x",
  LOG_LEVEL: "silent",
});
const home = { label: "Casa", location: { lat: -4.8686, lng: -79.1325 }, reference: "Frente al parque, casa verde" };

describe("identity.account_deleted → customers borra perfil y direcciones", () => {
  let app: INestApplication;
  let db: Db;
  let closeDb: () => Promise<void>;
  let relay: OutboxRelay;
  const tokens = new FakeAccessTokenVerifier();
  const authProvider = new FakeAuthProvider();

  const call = (method: "post" | "delete", path: string, token: string) =>
    request(app.getHttpServer())[method](path).set("Authorization", `Bearer ${token}`);

  async function customerWithData() {
    const id = uuidv7();
    await db.insert(accounts).values({ id, email: `${id}@example.com`, status: "active" });
    await db.insert(accountRoles).values({ accountId: id, role: "customer", status: "approved" });
    await db.insert(customerProfiles).values({ accountId: id, fullName: "Ana Pérez", phone: "+593991234567" });
    const token = tokens.issue(id);
    const first = await call("post", "/v1/me/addresses", token).set("Idempotency-Key", uuidv7()).send(home).expect(201);
    await call("post", "/v1/me/addresses", token).set("Idempotency-Key", uuidv7()).send({ ...home, label: "Trabajo" }).expect(201);
    await call("delete", `/v1/me/addresses/${first.body.id}`, token).expect(204); // soft-deleted: también se borra
    return { id, token };
  }
  const dataOf = async (accountId: string) => ({
    profiles: (await db.select().from(customerProfiles).where(eq(customerProfiles.accountId, accountId))).length,
    addresses: (await db.select().from(addresses).where(eq(addresses.accountId, accountId))).length,
  });

  beforeAll(async () => {
    ({ db, close: closeDb } = await createTestDb());
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ENV)
      .useValue(env)
      .overrideProvider(DB)
      .useValue(db)
      .overrideProvider(ACCESS_TOKEN_VERIFIER)
      .useValue(tokens)
      .overrideProvider(AUTH_PROVIDER)
      .useValue(authProvider)
      .compile();
    app = moduleRef.createNestApplication({ logger: false });
    app.setGlobalPrefix("v1");
    await app.init();
    relay = app.get(OutboxRelay);
  });
  afterAll(async () => {
    await app.close();
    await closeDb();
  });

  it("tras un ciclo del relay no queda nada de la cuenta en customers; otra cuenta no se toca", async () => {
    const me = await customerWithData();
    const other = await customerWithData();
    expect(await dataOf(me.id)).toEqual({ profiles: 1, addresses: 2 });

    await call("delete", "/v1/me", me.token).expect(202);
    expect(await dataOf(me.id)).toEqual({ profiles: 1, addresses: 2 }); // todavía no: va por evento
    await relay.drainOnce();

    expect(await dataOf(me.id)).toEqual({ profiles: 0, addresses: 0 });
    expect(await dataOf(other.id)).toEqual({ profiles: 1, addresses: 2 });
  });

  it("con Supabase caído, los datos de customers se borran igual; el evento queda para reintento", async () => {
    const me = await customerWithData();
    await call("delete", "/v1/me", me.token).expect(202);
    authProvider.down = true;
    try {
      await relay.drainOnce();
    } finally {
      authProvider.down = false;
    }
    expect(await dataOf(me.id)).toEqual({ profiles: 0, addresses: 0 });
    const pending = await db.execute<{ published: boolean }>(
      sql`select published_at is not null as published from platform.outbox_events where aggregate_id = ${me.id}`,
    );
    expect(pending.rows).toEqual([{ published: false }]);
  });

  it("una reentrega del evento no falla ni repite el efecto", async () => {
    const me = await customerWithData();
    await call("delete", "/v1/me", me.token).expect(202);
    await relay.drainOnce();
    await db.execute(sql`update platform.outbox_events set published_at = null where aggregate_id = ${me.id}`);

    expect(await relay.drainOnce()).toBe(1);
    const rows = await db.execute<{ consumer: string; published: boolean }>(
      sql`select p.consumer, o.published_at is not null as published
          from platform.processed_events p join platform.outbox_events o on o.id = p.event_id
          where o.aggregate_id = ${me.id} order by p.consumer`,
    );
    expect(rows.rows).toEqual([
      { consumer: "customers.erase_customer_data", published: true },
      { consumer: "identity.delete_auth_user", published: true },
      { consumer: "notifications.delete_push_devices", published: true },
    ]);
  });
});
