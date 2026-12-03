import { AuthApiError, AuthRetryableFetchError } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { mapSignInError, SupabaseAuthSession } from "./supabase-auth-session";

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

describe("SupabaseAuthSession.completeFromUrl", () => {
  it("con sesión abierta no usa el enlace (no cambia a otra cuenta)", async () => {
    const now = Math.floor(Date.now() / 1000);
    const stored = new Map([
      [
        "sb-x-auth-token",
        JSON.stringify({
          access_token: "at",
          refresh_token: "rt",
          token_type: "bearer",
          expires_in: 3600,
          expires_at: now + 3600,
          user: { id: "0195f0a0-0000-7000-8000-000000000001", email: "ana@example.com", aud: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "" },
        }),
      ],
    ]);
    const storage = {
      getItem: async (k: string) => stored.get(k) ?? null,
      setItem: async (k: string, v: string) => void stored.set(k, v),
      removeItem: async (k: string) => void stored.delete(k),
    };
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const session = new SupabaseAuthSession({ url: "https://x.supabase.co", publishableKey: "k" }, storage);

    expect(await session.completeFromUrl("appdelivery://auth-callback?token_hash=th&type=email")).toBe("session_exists");
    expect(await session.currentEmail()).toBe("ana@example.com");
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});
