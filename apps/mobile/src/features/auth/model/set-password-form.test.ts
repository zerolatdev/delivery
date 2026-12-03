import { describe, expect, it } from "vitest";
import { setPasswordErrorKey, validateSetPasswordForm } from "./set-password-form";

describe("validateSetPasswordForm", () => {
  it("acepta 8 caracteres iguales en ambos campos", () => {
    expect(validateSetPasswordForm({ password: "12345678", confirmation: "12345678" })).toEqual({});
  });
  it("largo fuera de 8-72", () => {
    expect(validateSetPasswordForm({ password: "1234567", confirmation: "1234567" })).toEqual({ password: "auth.error.passwordLength" });
    expect(validateSetPasswordForm({ password: "x".repeat(73), confirmation: "x".repeat(73) }).password).toBe("auth.error.passwordLength");
  });
  it("no coinciden", () => {
    expect(validateSetPasswordForm({ password: "12345678", confirmation: "12345679" })).toEqual({ confirmation: "auth.error.passwordMismatch" });
  });
});

describe("setPasswordErrorKey", () => {
  it.each([
    ["ok", null],
    ["weak_password", "auth.error.weakPassword"],
    ["network", "auth.error.network"],
  ] as const)("%s → %s", (result, key) => expect(setPasswordErrorKey(result)).toBe(key));
});
