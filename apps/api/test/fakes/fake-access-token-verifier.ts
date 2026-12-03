import { randomUUID } from "node:crypto";
import type {
  AccessTokenError,
  AccessTokenVerifier,
  VerifiedAccessToken,
} from "../../src/modules/identity/domain/ports/access-token-verifier.js";
import { type AccountId, domainError, err, ok, type Result } from "../../src/shared-kernel/index.js";

/** Verificador en memoria para pruebas: solo acepta los tokens que él mismo emitió. */
export class FakeAccessTokenVerifier implements AccessTokenVerifier {
  private readonly tokens = new Map<string, AccountId>();

  issue(accountId: string): string {
    const token = `fake-${randomUUID()}`;
    this.tokens.set(token, accountId as AccountId);
    return token;
  }

  async verify(token: string): Promise<Result<VerifiedAccessToken, AccessTokenError>> {
    const accountId = this.tokens.get(token);
    return accountId
      ? ok({ accountId })
      : err(domainError("invalid", "INVALID_ACCESS_TOKEN", "Token desconocido"));
  }
}
