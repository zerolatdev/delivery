import { AuthApiError, AuthRetryableFetchError } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { mapSignInError } from "./supabase-auth-session";

describe("mapSignInError", () => {
  it("sin red → network (la app reintenta, no dice credenciales malas)", () => {
    expect(mapSignInError(new AuthRetryableFetchError("Failed to fetch", 0))).toBe("network");
  });
  it("correo sin confirmar", () => {
    expect(mapSignInError(new AuthApiError("Email not confirmed", 400, "email_not_confirmed"))).toBe("email_not_confirmed");
  });
  it("cualquier otro rechazo → invalid_credentials, sin revelar si el correo existe", () => {
    expect(mapSignInError(new AuthApiError("Invalid login credentials", 400, "invalid_credentials"))).toBe("invalid_credentials");
    expect(mapSignInError(new AuthApiError("User not found", 400, "user_not_found"))).toBe("invalid_credentials");
  });
});
