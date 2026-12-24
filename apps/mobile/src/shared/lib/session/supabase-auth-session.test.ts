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

/** Sesión guardada en el teléfono que vence en `expiresIn` segundos; null: ninguna. */
function storedSession(expiresIn: number | null = 3600) {
  const stored = new Map<string, string>();
  const save = (seconds: number) =>
    stored.set(
      "sb-x-auth-token",
      JSON.stringify({
        access_token: "at",
        refresh_token: "rt",
        token_type: "bearer",
        expires_in: 3600,
        expires_at: Math.floor(Date.now() / 1000) + seconds,
        user: { id: ACCOUNT_ID, email: "ana@example.com", aud: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "" },
      }),
    );
  if (expiresIn !== null) save(expiresIn);
  const storage = {
    getItem: async (k: string) => stored.get(k) ?? null,
    setItem: async (k: string, v: string) => void stored.set(k, v),
    removeItem: async (k: string) => void stored.delete(k),
  };
  return { save, session: new SupabaseAuthSession({ url: "https://x.supabase.co", publishableKey: "k" }, storage) };
}
const ACCOUNT_ID = "0195f0a0-0000-7000-8000-000000000001";

describe("SupabaseAuthSession.completeFromUrl", () => {
  it("con sesión abierta no usa el enlace (no cambia a otra cuenta)", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const { session } = storedSession();

    expect(await session.completeFromUrl("appdelivery://auth-callback?token_hash=th&type=email")).toBe("session_exists");
    expect(await session.currentEmail()).toBe("ana@example.com");
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});

describe("SupabaseAuthSession.currentAccountId", () => {
  it("sin señal y con el token vencido sigue sabiendo de quién es la sesión, hasta cerrarla", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("Failed to fetch"));
    const { session, save } = storedSession();
    expect(await session.currentAccountId()).toBe(ACCOUNT_ID);

    save(-60);
    expect(await session.currentAccountId()).toBe(ACCOUNT_ID);
    save(3600);
    await session.signOut();
    expect(await session.currentAccountId()).toBeNull();
    fetchSpy.mockRestore();
  });
});

describe("SupabaseAuthSession.onChange al abrir la app", () => {
  /** Estados que ve la app hasta que `done` se cumple. */
  async function statesUntil(session: SupabaseAuthSession, done: (states: string[]) => boolean) {
    const states: string[] = [];
    const stop = session.onChange((s) => states.push(s));
    await vi.waitFor(() => expect(done(states)).toBe(true), { timeout: 1_000 });
    stop();
    return states;
  }

  it("sin señal y con el token vencido entra enseguida, sin esperar al refresco", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("Failed to fetch"));
    const { session } = storedSession(-60);
    expect(await statesUntil(session, (s) => s.length > 0)).toEqual(["signed_in"]);
    expect(await session.currentAccountId()).toBe(ACCOUNT_ID);
    fetchSpy.mockRestore();
  });

  it("si el servidor rechaza la sesión guardada, sale", async () => {
    const body = JSON.stringify({ code: "refresh_token_not_found", message: "Invalid Refresh Token" });
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response(body, { status: 400 }));
    const { session } = storedSession(-60);
    expect((await statesUntil(session, (s) => s.includes("signed_out"))).at(-1)).toBe("signed_out");
    expect(await session.currentAccountId()).toBeNull();
    fetchSpy.mockRestore();
  });

  it("sin sesión guardada va a la bienvenida", async () => {
    const { session } = storedSession(null);
    expect(await statesUntil(session, (s) => s.length > 0)).toEqual(["signed_out"]);
  });
});
