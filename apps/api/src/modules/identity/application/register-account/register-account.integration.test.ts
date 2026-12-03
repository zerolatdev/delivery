import { eq } from "drizzle-orm";
import { v7 as uuidv7 } from "uuid";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { FakeAuthProvider } from "../../../../../test/fakes/fake-auth-provider.js";
import { createTestDb } from "../../../../../test/test-db.js";
import { DbExecutor, type Db } from "../../../../platform/db/index.js";
import { DrizzleUnitOfWork } from "../../../../platform/db/unit-of-work.js";
import type { AccountId } from "../../../../shared-kernel/index.js";
import { LegalDocumentsService } from "../../../legal/legal-documents.service.js";
import { LegalApiCatalog } from "../../infrastructure/legal/legal-api.catalog.js";
import { DrizzleAccountRepository } from "../../infrastructure/persistence/drizzle-account.repository.js";
import { DrizzleConsentRepository } from "../../infrastructure/persistence/drizzle-consent.repository.js";
import { accountRoles, accounts, consentEvidence, consents } from "../../infrastructure/persistence/identity.schema.js";
import type { RegisterAccountCommand } from "./register-account.command.js";
import { RegisterAccount } from "./register-account.handler.js";

// Borradores publicados por la migración 0003.
const TERMS = "019ae4a0-0000-7000-8000-000000000001";
const PRIVACY = "019ae4a0-0000-7000-8000-000000000002";

describe("RegisterAccount (PGlite)", () => {
  let db: Db;
  let close: () => Promise<void>;
  let auth: FakeAuthProvider;
  let register: RegisterAccount;

  const command = (overrides: Partial<RegisterAccountCommand> = {}): RegisterAccountCommand => ({
    email: `ana-${uuidv7()}@example.com`,
    role: "customer",
    acceptedDocumentIds: [TERMS, PRIVACY],
    marketingOptIn: false,
    source: "mobile",
    evidence: { ip: "190.152.1.20", userAgent: "app/1.0" },
    ...overrides,
  });
  const accountsWith = (email: string) => db.select().from(accounts).where(eq(accounts.email, email.toLowerCase()));
  const consentsOf = (accountId: string) =>
    db.select().from(consents).where(eq(consents.accountId, accountId)).orderBy(consents.occurredAt, consents.id);

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
  });
  beforeEach(() => {
    const executor = new DbExecutor(db);
    auth = new FakeAuthProvider();
    register = new RegisterAccount({
      uow: new DrizzleUnitOfWork(db),
      accounts: new DrizzleAccountRepository(executor),
      consents: new DrizzleConsentRepository(executor),
      authProvider: auth,
      legalCatalog: new LegalApiCatalog({ currentDocuments: () => new LegalDocumentsService(db).current() }),
      newAccountId: () => uuidv7() as AccountId,
      now: () => new Date(),
    });
  });
  afterAll(() => close());

  it("registra: cuenta activa con rol customer, usuario en el proveedor con el mismo id y consentimientos con hash", async () => {
    const cmd = command({ marketingOptIn: true });
    const result = await register.execute(cmd);
    expect(result).toMatchObject({ ok: true, value: { status: "registered" } });
    const accountId = (result.ok && result.value.status === "registered" && result.value.accountId) as AccountId;

    const [account] = await accountsWith(cmd.email);
    expect(account).toMatchObject({ id: accountId, status: "active" });
    expect(await db.select().from(accountRoles).where(eq(accountRoles.accountId, accountId))).toMatchObject([
      { role: "customer", status: "approved" },
    ]);
    expect(auth.users.get(accountId)).toBe(cmd.email);
    expect(auth.confirmationsSent).toEqual([cmd.email]);

    const rows = await consentsOf(accountId);
    expect(rows.map((r) => [r.purpose, r.granted, r.legalDocumentId])).toEqual([
      ["privacy_policy", true, PRIVACY],
      ["terms", true, TERMS],
      ["marketing", true, null],
    ]);
    expect(rows.slice(0, 2).every((r) => /^[0-9a-f]{64}$/.test(r.legalDocumentHash ?? ""))).toBe(true);
    const evidence = await db.select().from(consentEvidence).innerJoin(consents, eq(consents.id, consentEvidence.consentId)).where(eq(consents.accountId, accountId));
    expect(evidence).toHaveLength(3);
  });

  it("repetir un registro completo responde already_registered sin duplicar nada", async () => {
    const cmd = command();
    const first = await register.execute(cmd);
    const accountId = first.ok && first.value.status === "registered" ? first.value.accountId : "";
    expect(await register.execute({ ...cmd, email: cmd.email.toUpperCase() })).toEqual({
      ok: true,
      value: { status: "already_registered" },
    });
    expect(await accountsWith(cmd.email)).toHaveLength(1);
    expect(await consentsOf(accountId)).toHaveLength(2);
    expect(auth.users.size).toBe(1);
  });

  it("una cuenta activa no recibe más correos de confirmación, por más reintentos que haya (sin bombardeo)", async () => {
    const cmd = command();
    await register.execute(cmd);
    for (let i = 0; i < 5; i++) await register.execute({ ...cmd, marketingOptIn: i % 2 === 0 });
    expect(auth.confirmationsSent).toEqual([cmd.email]);
  });

  it("proveedor caído: la cuenta queda pending con sus consentimientos y el reintento la completa con el mismo id", async () => {
    const cmd = command();
    auth.down = true;
    expect(await register.execute(cmd)).toMatchObject({ ok: false, error: { code: "AUTH_PROVIDER_UNAVAILABLE" } });
    const [pending] = await accountsWith(cmd.email);
    expect(pending).toMatchObject({ status: "pending" });
    expect(await consentsOf(pending!.id)).toHaveLength(2);

    auth.down = false;
    expect(await register.execute(cmd)).toEqual({ ok: true, value: { status: "registered", accountId: pending!.id } });
    expect(await consentsOf(pending!.id)).toHaveLength(2);
    expect((await accountsWith(cmd.email))[0]).toMatchObject({ status: "active" });
  });

  it("el usuario se crea en el proveedor sin contraseña", async () => {
    const createUser = auth.createUser.bind(auth);
    const inputs: object[] = [];
    auth.createUser = async (input) => (inputs.push(input), createUser(input));
    await register.execute(command());
    expect(inputs).toHaveLength(1);
    expect(Object.keys(inputs[0]!).sort()).toEqual(["email", "id"]);
  });

  it("dos registros simultáneos del mismo correo crean una sola cuenta", async () => {
    const cmd = command();
    const results = await Promise.all([register.execute(cmd), register.execute(cmd)]);
    expect(results.every((r) => r.ok)).toBe(true);
    expect(await accountsWith(cmd.email)).toHaveLength(1);
    expect(auth.users.size).toBe(1);
  });

  it("documentos que no son los vigentes → LEGAL_DOCUMENT_OUTDATED sin crear nada", async () => {
    const cmd = command({ acceptedDocumentIds: [TERMS] });
    expect(await register.execute(cmd)).toMatchObject({ ok: false, error: { code: "LEGAL_DOCUMENT_OUTDATED" } });
    expect(await accountsWith(cmd.email)).toHaveLength(0);
  });

  it("correo inválido → INVALID_EMAIL", async () => {
    expect(await register.execute(command({ email: "no-es-correo" }))).toMatchObject({
      ok: false,
      error: { kind: "invalid", code: "INVALID_EMAIL" },
    });
  });
});
