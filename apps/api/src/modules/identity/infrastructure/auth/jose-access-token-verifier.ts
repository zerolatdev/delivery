import { createRemoteJWKSet, errors, jwtVerify } from "jose";
import { domainError, err, ok, parseAccountId, type Result } from "../../../../shared-kernel/index.js";
import type {
  AccessTokenError,
  AccessTokenVerifier,
  VerifiedAccessToken,
} from "../../domain/ports/access-token-verifier.js";

const invalid = () => err(domainError("invalid", "INVALID_ACCESS_TOKEN", "Access token inválido"));

/**
 * Verifica access tokens de Supabase Auth con su clave pública (JWKS, firma asimétrica).
 * No necesita el secreto JWT del proyecto; `jose` cachea las claves y las vuelve a pedir si rotan.
 */
export class JoseAccessTokenVerifier implements AccessTokenVerifier {
  private readonly issuer: string;
  private readonly jwks: ReturnType<typeof createRemoteJWKSet>;

  constructor(supabaseUrl: string) {
    this.issuer = `${supabaseUrl.replace(/\/+$/, "")}/auth/v1`;
    this.jwks = createRemoteJWKSet(new URL(`${this.issuer}/.well-known/jwks.json`), { timeoutDuration: 3_000 });
  }

  async verify(token: string): Promise<Result<VerifiedAccessToken, AccessTokenError>> {
    try {
      const { payload } = await jwtVerify(token, this.jwks, {
        issuer: this.issuer,
        audience: "authenticated",
        algorithms: ["ES256", "RS256"],
        clockTolerance: 5,
      });
      const accountId = typeof payload.sub === "string" ? parseAccountId(payload.sub) : null;
      // Los usuarios anónimos de Supabase no son cuentas de la plataforma.
      if (!accountId || payload.is_anonymous === true) return invalid();
      return ok({ accountId });
    } catch (error) {
      return isProviderFailure(error)
        ? err(domainError("unavailable", "AUTH_PROVIDER_UNAVAILABLE", "No se pudo obtener el JWKS de Supabase"))
        : invalid();
    }
  }
}

// Fallo al leer el JWKS (red caída, timeout, respuesta rota) ≠ token inválido.
function isProviderFailure(error: unknown): boolean {
  if (!(error instanceof errors.JOSEError)) return true;
  return error.code === "ERR_JWKS_TIMEOUT" || error.code === "ERR_JWKS_INVALID";
}
