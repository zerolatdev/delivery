import { describe, expect, it } from "vitest";
import { signInErrorKey, validateLoginForm } from "./login-form";

describe("validateLoginForm", () => {
  it("acepta un correo con espacios y mayúsculas", () => {
    expect(validateLoginForm({ email: "  Ana@Example.com ", password: "x" })).toEqual({});
  });
  it("pide correo válido y contraseña", () => {
    expect(validateLoginForm({ email: "ana@", password: "" })).toEqual({
      email: "auth.error.emailInvalid",
      password: "auth.error.passwordRequired",
    });
  });
});

describe("signInErrorKey", () => {
  it.each([
    ["ok", null],
    ["invalid_credentials", "auth.error.invalidCredentials"],
    ["email_not_confirmed", "auth.error.emailNotConfirmed"],
    ["network", "auth.error.network"],
  ] as const)("%s → %s", (result, key) => expect(signInErrorKey(result)).toBe(key));
});
