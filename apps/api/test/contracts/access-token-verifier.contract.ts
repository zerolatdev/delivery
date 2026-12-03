import { beforeAll, describe, expect, it } from "vitest";
import type { AccessTokenVerifier } from "../../src/modules/identity/domain/ports/access-token-verifier.js";

export interface AccessTokenVerifierHarness {
  readonly verifier: AccessTokenVerifier;
  /** Emite un token que el verificador debe aceptar para esa cuenta. */
  issue(accountId: string): Promise<string>;
  /** Tokens con nombre que el verificador debe rechazar como inválidos. */
  rejected(): Promise<Record<string, string>>;
}

// Suite de contrato (regla L de CLAUDE.md): el fake y el adaptador real deben pasarla igual.
export function accessTokenVerifierContract(name: string, setup: () => Promise<AccessTokenVerifierHarness>): void {
  describe(`${name} cumple el contrato de AccessTokenVerifier`, () => {
    let harness: AccessTokenVerifierHarness;
    beforeAll(async () => {
      harness = await setup();
    });

    it("acepta un token válido y devuelve su cuenta", async () => {
      const accountId = "c24554fe-1403-46fa-b32d-d337bec7803d";
      const result = await harness.verifier.verify(await harness.issue(accountId));
      expect(result).toEqual({ ok: true, value: { accountId } });
    });

    it("rechaza un token mal formado", async () => {
      const result = await harness.verifier.verify("no-es-un-token");
      expect(result).toMatchObject({ ok: false, error: { kind: "invalid", code: "INVALID_ACCESS_TOKEN" } });
    });

    it("rechaza los tokens inválidos del proveedor", async () => {
      for (const [label, token] of Object.entries(await harness.rejected())) {
        const result = await harness.verifier.verify(token);
        expect(result, label).toMatchObject({ ok: false, error: { code: "INVALID_ACCESS_TOKEN" } });
      }
    });
  });
}
