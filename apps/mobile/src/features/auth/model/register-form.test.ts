import { describe, expect, it } from "vitest";
import { type RegisterForm, registerFailure, validateRegisterForm } from "./register-form";

const valid: RegisterForm = {
  email: "ana@example.com",
  fullName: "Ana Pérez",
  phone: "099 123 4567",
  acceptLegal: true,
  marketingOptIn: false,
};

describe("validateRegisterForm", () => {
  it("acepta un registro válido sin marketing", () => {
    expect(validateRegisterForm(valid)).toEqual({});
  });
  it("exige aceptar términos y privacidad", () => {
    expect(validateRegisterForm({ ...valid, acceptLegal: false })).toEqual({ acceptLegal: "register.error.acceptLegal" });
  });
  it.each(["072345678", "+593 7 234 5678", "0991234"])("rechaza el teléfono %s", (phone) => {
    expect(validateRegisterForm({ ...valid, phone }).phone).toBe("register.error.phone");
  });
  it("rechaza nombre y correo inválidos", () => {
    expect(validateRegisterForm({ ...valid, fullName: " A ", email: "ana@" })).toEqual({
      fullName: "register.error.fullName",
      email: "auth.error.emailInvalid",
    });
  });
});

describe("registerFailure", () => {
  it.each([
    [400, "INVALID_PHONE", { field: "phone", message: "register.error.phone" }],
    [409, "LEGAL_DOCUMENT_OUTDATED", { field: "acceptLegal", message: "register.error.legalOutdated", reloadLegal: true }],
    [429, "TOO_MANY_REQUESTS", { message: "register.error.tooMany" }],
    [null, null, { message: "auth.error.network" }],
    [503, "AUTH_PROVIDER_UNAVAILABLE", { message: "register.error.unavailable" }],
  ] as const)("%s %s", (status, code, expected) => expect(registerFailure(status, code)).toEqual(expected));
});
