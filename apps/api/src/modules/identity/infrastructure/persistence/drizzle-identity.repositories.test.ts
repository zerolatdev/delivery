import { eq, sql } from "drizzle-orm";
import { v7 as uuidv7 } from "uuid";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb } from "../../../../../test/test-db.js";
import { DbExecutor, type Db } from "../../../../platform/db/index.js";
import { DrizzleUnitOfWork } from "../../../../platform/db/unit-of-work.js";
import { type AccountId, ok } from "../../../../shared-kernel/index.js";
import { Account } from "../../domain/account.js";
import { ConsentLedger, type LegalDocumentRef } from "../../domain/consent-ledger.js";
import type { Email } from "../../domain/email.js";
import { DrizzleAccountRepository } from "./drizzle-account.repository.js";
import { DrizzleConsentRepository } from "./drizzle-consent.repository.js";
import { consentEvidence, consents } from "./identity.schema.js";

const now = new Date("2026-12-03T10:00:00Z");
const terms: LegalDocumentRef = { id: "019ae4a0-0000-7000-8000-000000000001", kind: "terms", contentHash: "a".repeat(64) };
const privacy: LegalDocumentRef = { id: "019ae4a0-0000-7000-8000-000000000002", kind: "privacy_policy", contentHash: "b".repeat(64) };

describe("repositorios de identity (PGlite)", () => {
  let db: Db;
  let close: () => Promise<void>;
  let uow: DrizzleUnitOfWork;
  let accounts: DrizzleAccountRepository;
  let consentRepo: DrizzleConsentRepository;

  const newAccount = (email = `${uuidv7()}@example.com`) => Account.register(uuidv7() as AccountId, email as Email);
  const inTx = <T>(work: () => Promise<T>) => uow.run(async () => ok(await work()));

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    const executor = new DbExecutor(db);
    uow = new DrizzleUnitOfWork(db);
    accounts = new DrizzleAccountRepository(executor);
    consentRepo = new DrizzleConsentRepository(executor);
  });
  afterAll(() => close());

  describe("DrizzleAccountRepository", () => {
    it("insertPending crea la cuenta una vez; el mismo correo no crea otra", async () => {
      const first = newAccount("ana@example.com");
      expect(await accounts.insertPending(first)).toEqual({ created: true });
      expect(await accounts.insertPending(newAccount("ana@example.com"))).toEqual({ created: false });
      expect((await accounts.findByEmail("ana@example.com" as Email))?.toSnapshot()).toMatchObject({ id: first.id, status: "pending" });
    });

    it("save guarda estado y roles, y al volver a guardar actualiza los roles", async () => {
      const account = newAccount();
      await accounts.insertPending(account);
      account.activate(now);
      account.grantRole("customer", now);
      account.grantRole("courier", now);
      await inTx(() => accounts.save(account));

      const email = account.toSnapshot().email!;
      const loaded = (await accounts.findByEmail(email))!;
      expect(loaded.toSnapshot()).toEqual(account.toSnapshot());

      loaded.decideRole("courier", "approved", account.id, now);
      await inTx(() => accounts.save(loaded));
      expect((await accounts.findByEmail(email))!.approvedRoles()).toEqual(new Set(["customer", "courier"]));
    });

    it("save exige una transacción", async () => {
      await expect(accounts.save(newAccount())).rejects.toThrow(/transacción activa/);
    });

    it("findByEmail devuelve null si no existe", async () => {
      expect(await accounts.findByEmail("nadie@example.com" as Email)).toBeNull();
    });
  });

  describe("DrizzleConsentRepository", () => {
    const registered = async () => {
      const account = newAccount();
      await accounts.insertPending(account);
      return account.id;
    };

    it("append + historyOf reconstruyen el ledger en orden, con documento y hash", async () => {
      const accountId = await registered();
      const ledger = new ConsentLedger([]);
      const accepted = ledger.acceptLegalDocuments([terms.id, privacy.id], [terms, privacy], "mobile", now);
      if (!accepted.ok) throw new Error("setup");
      const marketing = ledger.setMarketing(true, "mobile", now)!;
      const events = [...accepted.value, marketing];
      await inTx(() => consentRepo.append(accountId, events, { ip: "190.152.1.20", userAgent: "app/1.0" }));

      expect(await consentRepo.historyOf(accountId)).toEqual(events);
      const evidence = await db
        .select({ ip: consentEvidence.ip, userAgent: consentEvidence.userAgent })
        .from(consentEvidence)
        .innerJoin(consents, eq(consents.id, consentEvidence.consentId))
        .where(eq(consents.accountId, accountId));
      expect(evidence).toEqual(Array(3).fill({ ip: "190.152.1.20", userAgent: "app/1.0" }));
    });

    it("sin IP ni user agent no inserta evidencia", async () => {
      const accountId = await registered();
      const event = new ConsentLedger([]).setMarketing(true, "web", now)!;
      await inTx(() => consentRepo.append(accountId, [event], { ip: null, userAgent: null }));
      const rows = await db.execute(sql`select 1 from identity.consent_evidence e
        join identity.consents c on c.id = e.consent_id where c.account_id = ${accountId}`);
      expect(rows.rows).toEqual([]);
    });

    it("append exige una transacción", async () => {
      const accountId = await registered();
      const event = new ConsentLedger([]).setMarketing(true, "web", now)!;
      await expect(consentRepo.append(accountId, [event], { ip: null, userAgent: null })).rejects.toThrow(/transacción activa/);
    });

    it("consents es de solo inserción: UPDATE, DELETE y TRUNCATE fallan", async () => {
      const accountId = await registered();
      const event = new ConsentLedger([]).setMarketing(true, "web", now)!;
      await inTx(() => consentRepo.append(accountId, [event], { ip: null, userAgent: null }));
      await expect(db.update(consents).set({ granted: false }).where(eq(consents.accountId, accountId))).rejects.toThrow();
      await expect(db.delete(consents).where(eq(consents.accountId, accountId))).rejects.toThrow();
      await expect(db.execute(sql`truncate identity.consents cascade`)).rejects.toThrow();
    });

    it("la base exige documento en términos y privacidad, y lo prohíbe en marketing", async () => {
      const accountId = await registered();
      const base = { accountId, granted: true, source: "mobile" as const, occurredAt: now };
      await expect(db.insert(consents).values({ ...base, id: uuidv7(), purpose: "terms" })).rejects.toThrow();
      await expect(
        db.insert(consents).values({ ...base, id: uuidv7(), purpose: "marketing", legalDocumentId: terms.id, legalDocumentHash: terms.contentHash }),
      ).rejects.toThrow();
    });
  });
});
