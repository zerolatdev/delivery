import { describe, expect, it } from "vitest";
import type { AccountId } from "../../../shared-kernel/index.js";
import { Account } from "./account.js";
import type { Email } from "./email.js";

const id = "0195f0a0-0000-7000-8000-000000000001" as AccountId;
const adminId = "0195f0a0-0000-7000-8000-0000000000ad" as AccountId;
const email = "ana@example.com" as Email;
const t0 = new Date("2026-12-03T10:00:00Z");
const t1 = new Date("2026-12-03T11:00:00Z");

const activeCustomer = () => {
  const account = Account.register(id, email);
  account.activate(t0);
  account.grantRole("customer", t0);
  return account;
};

describe("Account", () => {
  it("se registra pendiente, sin roles ni acceso a roles", () => {
    const account = Account.register(id, email);
    expect(account.toSnapshot()).toMatchObject({ status: "pending", email, roles: [] });
    expect(account.approvedRoles()).toEqual(new Set());
  });

  it("activar es idempotente y conserva la primera fecha", () => {
    const account = Account.register(id, email);
    expect(account.activate(t0).ok).toBe(true);
    expect(account.activate(t1).ok).toBe(true);
    expect(account.toSnapshot()).toMatchObject({ status: "active", activatedAt: t0 });
  });

  it("customer se aprueba solo; merchant y courier quedan pendientes", () => {
    const account = activeCustomer();
    account.grantRole("merchant", t0);
    account.grantRole("courier", t0);
    expect(account.toSnapshot().roles.map((r) => [r.role, r.status])).toEqual([
      ["customer", "approved"],
      ["merchant", "pending"],
      ["courier", "pending"],
    ]);
    expect(account.approvedRoles()).toEqual(new Set(["customer"]));
  });

  it("pedir un rol que ya tiene no lo duplica ni lo reabre", () => {
    const account = activeCustomer();
    account.grantRole("courier", t0);
    account.decideRole("courier", "rejected", adminId, t1);
    account.grantRole("courier", t1);
    account.grantRole("customer", t1);
    expect(account.toSnapshot().roles.map((r) => [r.role, r.status])).toEqual([
      ["customer", "approved"],
      ["courier", "rejected"],
    ]);
  });

  it("admin no se puede pedir", () => {
    expect(activeCustomer().grantRole("admin", t0)).toMatchObject({ ok: false, error: { code: "ROLE_NOT_GRANTABLE" } });
  });

  it("un admin decide solo roles pendientes", () => {
    const account = activeCustomer();
    account.grantRole("courier", t0);
    expect(account.decideRole("courier", "approved", adminId, t1).ok).toBe(true);
    expect(account.toSnapshot().roles[1]).toEqual({ role: "courier", status: "approved", decidedAt: t1, decidedBy: adminId });
    expect(account.decideRole("courier", "rejected", adminId, t1)).toMatchObject({ error: { code: "ROLE_NOT_PENDING" } });
    expect(account.decideRole("merchant", "approved", adminId, t1)).toMatchObject({ error: { code: "ROLE_NOT_FOUND" } });
  });

  it("eliminar borra el correo, revoca roles y registra un solo AccountDeleted", () => {
    const account = activeCustomer();
    account.delete(t1);
    account.delete(t1);
    expect(account.toSnapshot()).toMatchObject({ status: "deleted", email: null, deletedAt: t1 });
    expect(account.toSnapshot().roles.every((r) => r.status === "revoked")).toBe(true);
    expect(account.approvedRoles()).toBeNull();
    expect(account.pullEvents()).toEqual([{ type: "identity.account_deleted", accountId: id, occurredAt: t1 }]);
    expect(account.pullEvents()).toEqual([]);
  });

  it("una cuenta eliminada no se activa ni recibe roles", () => {
    const account = Account.register(id, email);
    account.delete(t0);
    expect(account.activate(t1)).toMatchObject({ ok: false, error: { code: "ACCOUNT_DELETED" } });
    expect(account.grantRole("customer", t1)).toMatchObject({ ok: false, error: { code: "ACCOUNT_DELETED" } });
  });
});
