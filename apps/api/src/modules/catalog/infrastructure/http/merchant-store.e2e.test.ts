import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { merchantStoreResponseSchema, type Role } from "@delivery/shared";
import request from "supertest";
import { v7 as uuidv7 } from "uuid";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FakeAccessTokenVerifier } from "../../../../../test/fakes/fake-access-token-verifier.js";
import { createTestDb } from "../../../../../test/test-db.js";
import { AppModule } from "../../../../app.module.js";
import { loadEnv } from "../../../../platform/config/env.js";
import { ENV } from "../../../../platform/config/index.js";
import { DB, type Db } from "../../../../platform/db/index.js";
import { ACCESS_TOKEN_VERIFIER } from "../../../identity/domain/ports/access-token-verifier.js";
import { accountRoles, accounts } from "../../../identity/infrastructure/persistence/identity.schema.js";

const env = loadEnv({
  DATABASE_URL: "postgresql://u:p@localhost:5432/postgres",
  SUPABASE_URL: "https://abc.supabase.co",
  SUPABASE_SECRET_KEY: "sb_secret_x",
  LOG_LEVEL: "silent",
});

const profile = {
  name: "Asadero El Zumbeño",
  description: "Pollo a la brasa",
  location: { lat: -4.8686, lng: -79.1325 },
  prepTimeMinutes: 25,
  minimumOrderCents: 300,
};
const lunch = [{ weekday: 1, opensAt: "11:00", closesAt: "15:00" }];

describe("/v1/merchant/store", () => {
  let app: INestApplication;
  let db: Db;
  let closeDb: () => Promise<void>;
  const tokens = new FakeAccessTokenVerifier();

  async function account(role: Role = "merchant") {
    const id = uuidv7();
    await db.insert(accounts).values({ id, email: `${id}@example.com`, status: "active" });
    await db.insert(accountRoles).values({ accountId: id, role, status: "approved" });
    return tokens.issue(id);
  }
  const call = (method: "get" | "put" | "post" | "delete", path: string, token: string, body?: object) => {
    const req = request(app.getHttpServer())[method](`/v1/merchant/store${path}`).set("Authorization", `Bearer ${token}`);
    return body ? req.send(body) : req;
  };
  const store = (res: request.Response) => merchantStoreResponseSchema.parse(res.body).store;

  beforeAll(async () => {
    ({ db, close: closeDb } = await createTestDb());
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ENV)
      .useValue(env)
      .overrideProvider(DB)
      .useValue(db)
      .overrideProvider(ACCESS_TOKEN_VERIFIER)
      .useValue(tokens)
      .compile();
    app = moduleRef.createNestApplication({ logger: false });
    app.setGlobalPrefix("v1");
    await app.init();
  });
  afterAll(async () => {
    await app.close();
    await closeDb();
  });

  it("crea el comercio en borrador; repetir el PUT actualiza el mismo", async () => {
    const token = await account();
    expect((await call("get", "", token)).status).toBe(404);
    const created = store(await call("put", "", token, profile));
    expect(created).toMatchObject({ status: "draft", vertical: "restaurant", minimumOrder: { cents: 300, currency: "USD" }, schedule: [] });
    const updated = store(await call("put", "", token, { ...profile, name: "El Zumbeño", minimumOrderCents: null }));
    expect(updated).toMatchObject({ id: created.id, name: "El Zumbeño", minimumOrder: null });
    expect(store(await call("get", "", token))).toEqual(updated);
  });

  it("dos creaciones simultáneas de la misma cuenta dejan un solo comercio", async () => {
    const token = await account();
    const [a, b] = await Promise.all([call("put", "", token, profile), call("put", "", token, profile)]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(store(a).id).toBe(store(b).id);
  });

  it("no se publica sin horario; con horario queda activo", async () => {
    const token = await account();
    await call("put", "", token, profile);
    const early = await call("post", "/publish", token);
    expect([early.status, early.body.code]).toEqual([422, "STORE_NOT_PUBLISHABLE"]);
    expect(store(await call("put", "/schedule", token, { slots: lunch })).schedule).toEqual(lunch);
    const published = await call("post", "/publish", token);
    expect([published.status, store(published).status]).toEqual([200, "active"]);
  });

  it("rechaza un horario con franjas solapadas", async () => {
    const token = await account();
    await call("put", "", token, profile);
    const slots = [...lunch, { weekday: 1, opensAt: "14:00", closesAt: "16:00" }];
    const res = await call("put", "/schedule", token, { slots });
    expect([res.status, res.body.code]).toEqual([400, "INVALID_SCHEDULE"]);
  });

  it("pausa y reanuda", async () => {
    const token = await account();
    await call("put", "", token, profile);
    const paused = store(await call("put", "/pause", token, { minutes: 30 }));
    expect(new Date(paused.pausedUntil ?? 0).getTime()).toBeGreaterThan(Date.now());
    expect(store(await call("delete", "/pause", token)).pausedUntil).toBeNull();
  });

  it("solo para cuentas con rol merchant aprobado", async () => {
    const res = await call("put", "", await account("customer"), profile);
    expect(res.status).toBe(403);
  });
});
