import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { eq, inArray, sql } from "drizzle-orm";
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
import type { AccountId } from "../../../../shared-kernel/index.js";
import type { Email } from "../../domain/email.js";
import { ACCESS_TOKEN_VERIFIER } from "../../domain/ports/access-token-verifier.js";
import { AUTH_PROVIDER } from "../../domain/ports/auth-provider.js";
import { accountRoles, accounts, consentEvidence, consents } from "../persistence/identity.schema.js";

const env = loadEnv({
  DATABASE_URL: "postgresql://u:p@localhost:5432/postgres",
  SUPABASE_URL: "https://abc.supabase.co",
  SUPABASE_SECRET_KEY: "sb_secret_x",
  LOG_LEVEL: "silent",
});
const TERMS = "019ae4a0-0000-7000-8000-000000000001";
const PRIVACY = "019ae4a0-0000-7000-8000-000000000002";

type OutboxRow = { type: string; aggregate_id: string; payload: { accountId: string }; published: boolean; attempts: number };

describe("DELETE /v1/me", () => {
  let app: INestApplication;
  let db: Db;
  let closeDb: () => Promise<void>;
  let relay: OutboxRelay;
  const tokens = new FakeAccessTokenVerifier();
  const authProvider = new FakeAuthProvider();

  async function account() {
    const id = uuidv7();
    const email = `${id}@example.com`;
    await db.insert(accounts).values({ id, email, status: "active" });
    await db.insert(accountRoles).values({ accountId: id, role: "customer", status: "approved", decidedAt: new Date() });
    authProvider.users.set(id as AccountId, email as Email);
    const token = tokens.issue(id);
    await call("post", "/v1/me/legal-acceptances", token, { documentIds: [TERMS, PRIVACY], source: "mobile" }).expect(200);
    return { id, token };
  }
  const call = (method: "get" | "post" | "delete", path: string, token: string, body?: object) =>
    request(app.getHttpServer())[method](path).set("Authorization", `Bearer ${token}`).set("User-Agent", "app/1.0").send(body);
  const outboxOf = async (accountId: string) =>
    (
      await db.execute<OutboxRow>(
        sql`select type, aggregate_id, payload, published_at is not null as published, attempts
            from platform.outbox_events where aggregate_id = ${accountId}`,
      )
    ).rows;
  const evidenceOf = async (accountId: string) => {
    const ids = db.select({ id: consents.id }).from(consents).where(eq(consents.accountId, accountId));
    return db.select().from(consentEvidence).where(inArray(consentEvidence.consentId, ids));
  };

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

  it("elimina la cuenta, borra la evidencia, conserva los consentimientos y publica el evento", async () => {
    const me = await account();
    expect(await evidenceOf(me.id)).toHaveLength(2);

    expect((await call("delete", "/v1/me", me.token)).status).toBe(202);

    const [row] = await db.select().from(accounts).where(eq(accounts.id, me.id));
    expect(row).toMatchObject({ status: "deleted", email: null });
    expect(row?.deletedAt).toBeInstanceOf(Date);
    const roles = await db.select().from(accountRoles).where(eq(accountRoles.accountId, me.id));
    expect(roles.map((r) => r.status)).toEqual(["revoked"]);
    expect(await evidenceOf(me.id)).toEqual([]);
    expect(await db.select().from(consents).where(eq(consents.accountId, me.id))).toHaveLength(2);
    expect(await outboxOf(me.id)).toEqual([
      { type: "identity.account_deleted", aggregate_id: me.id, payload: expect.objectContaining({ accountId: me.id }), published: false, attempts: 0 },
    ]);
  });

  it("el token deja de servir de inmediato", async () => {
    const me = await account();
    await call("delete", "/v1/me", me.token).expect(202);
    expect((await call("get", "/v1/me", me.token)).status).toBe(401);
    expect((await call("delete", "/v1/me", me.token)).status).toBe(401);
  });

  it("tras un ciclo del relay, el usuario de Supabase queda borrado y una reentrega no repite el efecto", async () => {
    const me = await account();
    await call("delete", "/v1/me", me.token).expect(202);
    await relay.drainOnce();
    expect(authProvider.users.has(me.id as AccountId)).toBe(false);
    expect((await outboxOf(me.id))[0]?.published).toBe(true);

    const done = await db.execute<{ consumer: string }>(
      sql`select p.consumer from platform.processed_events p join platform.outbox_events o on o.id = p.event_id where o.aggregate_id = ${me.id}`,
    );
    expect(done.rows.map((r: { consumer: string }) => r.consumer)).toEqual(["identity.delete_auth_user"]);
  });

  it("si Supabase está caído, el evento queda pendiente para reintento", async () => {
    const me = await account();
    await call("delete", "/v1/me", me.token).expect(202);
    authProvider.down = true;
    try {
      await relay.drainOnce();
    } finally {
      authProvider.down = false;
    }
    expect(authProvider.users.has(me.id as AccountId)).toBe(true);
    expect(await outboxOf(me.id)).toEqual([expect.objectContaining({ published: false, attempts: 1 })]);
  });
});
