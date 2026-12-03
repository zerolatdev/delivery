import type { AccountStatus, Role, RoleStatus } from "@delivery/shared";
import { type AccountId, type DomainError, domainError, err, ok, type Result } from "../../../shared-kernel/index.js";
import { accessRoles } from "./account-access.js";
import type { Email } from "./email.js";
import type { IdentityEvent } from "./events.js";

export interface AccountRole {
  readonly role: Role;
  readonly status: RoleStatus;
  readonly decidedAt: Date | null;
  readonly decidedBy: AccountId | null;
}

export interface AccountSnapshot {
  readonly id: AccountId;
  readonly email: Email | null;
  readonly status: AccountStatus;
  readonly activatedAt: Date | null;
  readonly deletedAt: Date | null;
  readonly roles: readonly AccountRole[];
}

export type AccountError =
  | DomainError<"ACCOUNT_DELETED">
  | DomainError<"ROLE_NOT_GRANTABLE">
  | DomainError<"ROLE_NOT_FOUND">
  | DomainError<"ROLE_NOT_PENDING">;

const deletedError = () => domainError("rule_violation", "ACCOUNT_DELETED", "La cuenta fue eliminada");

/** Roles que se aprueban solos al pedirlos; merchant y courier esperan la decisión de un admin. */
const SELF_APPROVED: ReadonlySet<Role> = new Set(["customer"]);

export class Account {
  private events: IdentityEvent[] = [];

  private constructor(private state: AccountSnapshot) {}

  /** Cuenta local creada antes que el usuario en el proveedor de identidad (registro recuperable). */
  static register(id: AccountId, email: Email): Account {
    return new Account({ id, email, status: "pending", activatedAt: null, deletedAt: null, roles: [] });
  }

  static restore(snapshot: AccountSnapshot): Account {
    return new Account(snapshot);
  }

  get id(): AccountId {
    return this.state.id;
  }

  toSnapshot(): AccountSnapshot {
    return this.state;
  }

  /** Roles con los que puede operar (solo aprobados); null si no puede autenticarse. */
  approvedRoles(): ReadonlySet<Role> | null {
    return accessRoles(this.state);
  }

  /** pending → active. Repetirlo no cambia nada. */
  activate(now: Date): Result<void, AccountError> {
    if (this.state.status === "deleted") return err(deletedError());
    if (this.state.status === "pending") this.state = { ...this.state, status: "active", activatedAt: now };
    return ok(undefined);
  }

  /** Pedir un rol. Si ya lo tiene en cualquier estado, no cambia nada (lo rechazado no se repide solo). */
  grantRole(role: Role, now: Date): Result<void, AccountError> {
    if (this.state.status === "deleted") return err(deletedError());
    if (role === "admin") return err(domainError("forbidden", "ROLE_NOT_GRANTABLE", "El rol admin no se solicita"));
    if (this.state.roles.some((r) => r.role === role)) return ok(undefined);
    const status: RoleStatus = SELF_APPROVED.has(role) ? "approved" : "pending";
    const decidedAt = status === "approved" ? now : null;
    this.state = { ...this.state, roles: [...this.state.roles, { role, status, decidedAt, decidedBy: null }] };
    return ok(undefined);
  }

  /** Un admin aprueba o rechaza un rol pendiente. */
  decideRole(role: Role, decision: "approved" | "rejected", adminId: AccountId, now: Date): Result<void, AccountError> {
    if (this.state.status === "deleted") return err(deletedError());
    const current = this.state.roles.find((r) => r.role === role);
    if (!current) return err(domainError("not_found", "ROLE_NOT_FOUND", "La cuenta no tiene ese rol"));
    if (current.status !== "pending") return err(domainError("conflict", "ROLE_NOT_PENDING", "El rol ya fue decidido"));
    const decided: AccountRole = { role, status: decision, decidedAt: now, decidedBy: adminId };
    this.state = { ...this.state, roles: this.state.roles.map((r) => (r.role === role ? decided : r)) };
    return ok(undefined);
  }

  /** Borra el correo, revoca los roles y registra AccountDeleted una sola vez. */
  delete(now: Date): void {
    if (this.state.status === "deleted") return;
    const roles = this.state.roles.map((r) => ({ ...r, status: "revoked" as const, decidedAt: now, decidedBy: null }));
    this.state = { ...this.state, email: null, status: "deleted", deletedAt: now, roles };
    this.events.push({ type: "identity.account_deleted", accountId: this.state.id, occurredAt: now });
  }

  /** Eventos pendientes de escribir en el outbox; los entrega una sola vez. */
  pullEvents(): IdentityEvent[] {
    const events = this.events;
    this.events = [];
    return events;
  }
}
