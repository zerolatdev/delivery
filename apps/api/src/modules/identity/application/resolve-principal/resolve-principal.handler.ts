import type { Principal, PrincipalResolver } from "../../../../platform/auth/index.js";
import { type DomainError, ok, type Result } from "../../../../shared-kernel/index.js";
import { accessRoles } from "../../domain/account-access.js";
import type { AccessTokenVerifier } from "../../domain/ports/access-token-verifier.js";
import type { AccountReader } from "../../domain/ports/account-reader.js";

/** Token → cuenta → roles aprobados. Lo usa el AuthGuard en cada request. */
export class ResolvePrincipal implements PrincipalResolver {
  constructor(
    private readonly verifier: AccessTokenVerifier,
    private readonly accounts: AccountReader,
  ) {}

  async resolve(token: string): Promise<Result<Principal | null, DomainError>> {
    const verified = await this.verifier.verify(token);
    if (!verified.ok) return verified.error.kind === "unavailable" ? verified : ok(null);

    const account = await this.accounts.findById(verified.value.accountId);
    const roles = account && accessRoles(account);
    return ok(roles ? { accountId: verified.value.accountId, roles } : null);
  }
}
