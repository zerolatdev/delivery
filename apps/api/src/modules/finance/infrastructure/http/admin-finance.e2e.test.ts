import type { INestApplication } from "@nestjs/common";
import { courierBalancesResponseSchema } from "@delivery/shared";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { v7 as uuidv7 } from "uuid";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { journalEntryFixture } from "../../../../../test/contracts/journal-repository.contract.js";
import { FakeAccessTokenVerifier } from "../../../../../test/fakes/fake-access-token-verifier.js";
import { marketplace, type TestAccount } from "../../../../../test/fixtures/marketplace.js";
import { createTestDb } from "../../../../../test/test-db.js";
import { AppModule } from "../../../../app.module.js";
import { loadEnv } from "../../../../platform/config/env.js";
import { ENV } from "../../../../platform/config/index.js";
import { DB, UNIT_OF_WORK, type UnitOfWork } from "../../../../platform/db/index.js";
import { Money, ok } from "../../../../shared-kernel/index.js";
import { ACCESS_TOKEN_VERIFIER } from "../../../identity/domain/ports/access-token-verifier.js";
import { courierAccount, platformAccount } from "../../domain/account.js";
import { JOURNAL_REPOSITORY, type JournalRepository } from "../../domain/ports/journal.repository.js";

const env = loadEnv({
  DATABASE_URL: "postgresql://u:p@localhost:5432/postgres",
  SUPABASE_URL: "https://abc.supabase.co",
  SUPABASE_SECRET_KEY: "sb_secret_x",
  LOG_LEVEL: "silent",
});

describe("/v1/admin/finance", () => {
  let app: INestApplication;
  let closeDb: () => Promise<void>;
  let admin: TestAccount;
  let customer: TestAccount;
  const tokens = new FakeAccessTokenVerifier();
  const http = () => request(app.getHttpServer());
  const usd = (cents: number) => ({ cents, currency: "USD" });

  /** Repartidor que debe (positivo) o tiene a favor (negativo) esa cantidad. */
  async function courierWith(net: number): Promise<string> {
    const courier = uuidv7();
    const amount = Money.fromCents(Math.abs(net));
    if (!amount.ok) throw new Error("monto inválido");
    const [mine, theirs] = net > 0 ? (["debit", "credit"] as const) : (["credit", "debit"] as const);
    const entry = journalEntryFixture([
      { account: courierAccount(courier), direction: mine, amount: amount.value },
      { account: platformAccount("food_in_transit"), direction: theirs, amount: amount.value },
    ]);
    const journal = app.get<JournalRepository>(JOURNAL_REPOSITORY, { strict: false });
    await app.get<UnitOfWork>(UNIT_OF_WORK).run(async () => ok(await journal.append(entry)));
    return courier;
  }
  const pay = (courier: string, direction: string, cents: number, key = uuidv7()) =>
    http().post(`/v1/admin/finance/couriers/${courier}/payments`).set(admin.auth).set("Idempotency-Key", key).send({ direction, amount: usd(cents) });
  const balances = async () =>
    courierBalancesResponseSchema.parse((await http().get("/v1/admin/finance/courier-balances").set(admin.auth).expect(200)).body).couriers;

  beforeAll(async () => {
    const testDb = await createTestDb();
    closeDb = testDb.close;
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ENV)
      .useValue(env)
      .overrideProvider(DB)
      .useValue(testDb.db)
      .overrideProvider(ACCESS_TOKEN_VERIFIER)
      .useValue(tokens)
      .compile();
    app = moduleRef.createNestApplication({ logger: false });
    app.setGlobalPrefix("v1");
    await app.init();
    const market = await marketplace(app, testDb.db, tokens);
    customer = market.customer;
    admin = await market.account("admin");
  });
  afterAll(async () => {
    await app.close();
    await closeDb();
  });

  it("recibir justo lo que debe lo deja al día y lo saca de la lista; un centavo más se rechaza", async () => {
    const courier = await courierWith(120);
    expect(await balances()).toContainEqual({ courierId: courier, side: "owes", balance: usd(120) });
    expect((await pay(courier, "received", 121).expect(409)).body.code).toBe("PAYMENT_EXCEEDS_BALANCE");
    expect((await pay(courier, "received", 120).expect(200)).body).toEqual({ side: "settled", balance: usd(0) });
    expect((await balances()).map((b) => b.courierId)).not.toContain(courier);
  });

  it("paga al repartidor lo que tiene a favor, pero no en el sentido contrario", async () => {
    const courier = await courierWith(-1080);
    expect((await pay(courier, "received", 10).expect(409)).body.code).toBe("PAYMENT_EXCEEDS_BALANCE");
    expect((await pay(courier, "paid_out", 1000).expect(200)).body).toEqual({ side: "in_favor", balance: usd(80) });
  });

  it("repetir la clave no paga dos veces; con otro monto se rechaza", async () => {
    const courier = await courierWith(120);
    const key = uuidv7();
    await pay(courier, "received", 100, key).expect(200);
    expect((await pay(courier, "received", 100, key).expect(200)).body).toEqual({ side: "owes", balance: usd(20) });
    expect((await pay(courier, "received", 20, key).expect(422)).body.code).toBe("IDEMPOTENCY_KEY_REUSED");
  });

  it("de dos pagos simultáneos que juntos superan la deuda, solo entra uno", async () => {
    const courier = await courierWith(120);
    const results = await Promise.all([pay(courier, "received", 100), pay(courier, "received", 100)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await balances()).toContainEqual({ courierId: courier, side: "owes", balance: usd(20) });
  });

  it("exige rol admin, clave de idempotencia y un monto mayor que cero", async () => {
    const courier = await courierWith(120);
    const url = `/v1/admin/finance/couriers/${courier}/payments`;
    const body = { direction: "received", amount: usd(10) };
    await http().get("/v1/admin/finance/courier-balances").set(customer.auth).expect(403);
    await http().post(url).set(customer.auth).set("Idempotency-Key", uuidv7()).send(body).expect(403);
    await http().post(url).set(admin.auth).send(body).expect(400);
    await pay(courier, "received", 0).expect(400);
    await pay("no-es-un-id", "received", 10).expect(400);
  });
});
