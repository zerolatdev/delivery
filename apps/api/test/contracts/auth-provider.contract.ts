import { v7 as uuidv7 } from "uuid";
import { beforeAll, describe, expect, it } from "vitest";
import type { Email } from "../../src/modules/identity/domain/email.js";
import type { AuthProvider } from "../../src/modules/identity/domain/ports/auth-provider.js";
import type { AccountId } from "../../src/shared-kernel/index.js";

export interface AuthProviderHarness {
  readonly provider: AuthProvider;
  /** Una contraseña que la política del proveedor rechaza. */
  readonly weakPassword: string;
}

const user = () => ({
  id: uuidv7() as AccountId,
  email: `contrato-${uuidv7()}@example.com` as Email,
  password: "Clave-Segura-2026",
});

// Suite de contrato (regla L de CLAUDE.md): el fake y el adaptador real deben pasarla igual.
export function authProviderContract(name: string, setup: () => Promise<AuthProviderHarness>): void {
  describe(`${name} cumple el contrato de AuthProvider`, () => {
    let harness: AuthProviderHarness;
    beforeAll(async () => {
      harness = await setup();
    });

    it("crea un usuario nuevo", async () => {
      expect(await harness.provider.createUser(user())).toEqual({ ok: true, value: undefined });
    });

    it("repetir el mismo id y correo devuelve ok (reintento)", async () => {
      const input = user();
      await harness.provider.createUser(input);
      expect(await harness.provider.createUser(input)).toEqual({ ok: true, value: undefined });
    });

    it("el mismo correo con otro id es un conflicto", async () => {
      const input = user();
      await harness.provider.createUser(input);
      const result = await harness.provider.createUser({ ...input, id: uuidv7() as AccountId });
      expect(result).toMatchObject({ ok: false, error: { kind: "conflict", code: "EMAIL_ALREADY_REGISTERED" } });
    });

    it("el mismo id con otro correo es un conflicto", async () => {
      const input = user();
      await harness.provider.createUser(input);
      const result = await harness.provider.createUser({ ...input, email: `otro-${uuidv7()}@example.com` as Email });
      expect(result).toMatchObject({ ok: false, error: { kind: "conflict", code: "EMAIL_ALREADY_REGISTERED" } });
    });

    it("una contraseña débil se rechaza", async () => {
      const result = await harness.provider.createUser({ ...user(), password: harness.weakPassword });
      expect(result).toMatchObject({ ok: false, error: { kind: "invalid", code: "PASSWORD_REJECTED" } });
    });
  });
}
