import type { AuthProvider, AuthProviderError } from "../../src/modules/identity/domain/ports/auth-provider.js";
import type { Email } from "../../src/modules/identity/domain/email.js";
import { type AccountId, type DomainError, domainError, err, ok, type Result } from "../../src/shared-kernel/index.js";

/** Proveedor de identidad en memoria. `down = true` simula Supabase caído. */
export class FakeAuthProvider implements AuthProvider {
  readonly users = new Map<AccountId, Email>();
  readonly confirmationsSent: Email[] = [];
  down = false;

  async createUser(input: { id: AccountId; email: Email }): Promise<Result<void, AuthProviderError>> {
    if (this.down) return err(domainError("unavailable", "AUTH_PROVIDER_UNAVAILABLE", "caído"));
    const owner = [...this.users].find(([, email]) => email === input.email)?.[0];
    if (owner && owner !== input.id) return err(domainError("conflict", "EMAIL_ALREADY_REGISTERED", "ocupado"));
    const existing = this.users.get(input.id);
    if (existing && existing !== input.email) return err(domainError("conflict", "EMAIL_ALREADY_REGISTERED", "ocupado"));
    this.users.set(input.id, input.email);
    this.confirmationsSent.push(input.email);
    return ok(undefined);
  }

  async deleteUser(id: AccountId): Promise<Result<void, DomainError<"AUTH_PROVIDER_UNAVAILABLE">>> {
    if (this.down) return err(domainError("unavailable", "AUTH_PROVIDER_UNAVAILABLE", "caído"));
    this.users.delete(id);
    return ok(undefined);
  }
}
