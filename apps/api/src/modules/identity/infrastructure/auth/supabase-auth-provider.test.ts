import { v7 as uuidv7 } from "uuid";
import { describe, expect, it } from "vitest";
import { authProviderContract } from "../../../../../test/contracts/auth-provider.contract.js";
import { FakeAuthProvider } from "../../../../../test/fakes/fake-auth-provider.js";
import type { AccountId } from "../../../../shared-kernel/index.js";
import type { Email } from "../../domain/email.js";
import { SupabaseAuthProvider } from "./supabase-auth-provider.js";

const SECRET = "sb_secret_test";

/** Supabase Auth simulado con las respuestas medidas en el spike #11. */
function fakeSupabase() {
  const users = new Map<string, string>(); // id → email
  const resent: string[] = [];
  let override: ((path: string) => Response | "network" | undefined) | undefined;
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

  const fetchFn = (async (url: string | URL, init?: RequestInit) => {
    const path = String(url).replace("https://abc.supabase.co/auth/v1", "");
    const forced = override?.(path);
    if (forced === "network") throw new TypeError("fetch failed");
    if (forced) return forced;
    const headers = new Headers(init?.headers);
    if (headers.get("apikey") !== SECRET) return json(401, { error_code: "no_authorization" });
    const body = init?.body ? JSON.parse(String(init.body)) : {};

    if (init?.method === "POST" && path === "/admin/users") {
      if (body.email_confirm !== false) throw new Error("el adaptador debe crear sin confirmar");
      if ("password" in body) throw new Error("el adaptador no debe enviar contraseña");
      const existingEmail = users.get(body.id);
      if (existingEmail === body.email) return json(422, { error_code: "email_exists", msg: "already registered" });
      if (existingEmail) return json(500, { code: 500, error_code: "unexpected_failure", msg: 'ERROR: duplicate key value violates unique constraint "users_pkey" (SQLSTATE 23505)' });
      if ([...users.values()].includes(body.email)) return json(422, { error_code: "email_exists", msg: "already registered" });
      users.set(body.id, body.email);
      return json(200, { id: body.id, email: body.email, confirmation_sent_at: null });
    }
    if (init?.method === "GET" && path.startsWith("/admin/users/")) {
      const id = path.split("/").pop()!;
      return users.has(id) ? json(200, { id, email: users.get(id) }) : json(404, { error_code: "user_not_found" });
    }
    if (init?.method === "DELETE" && path.startsWith("/admin/users/")) {
      const id = path.split("/").pop()!;
      return users.delete(id) ? json(200, {}) : json(404, { error_code: "user_not_found" });
    }
    if (init?.method === "POST" && path === "/resend") {
      resent.push(body.email);
      return json(200, {});
    }
    return json(404, {});
  }) as typeof fetch;

  return { fetchFn, resent, setOverride: (fn: typeof override) => (override = fn) };
}

const input = () => ({
  id: uuidv7() as AccountId,
  email: `ana-${uuidv7()}@example.com` as Email,
});

authProviderContract("FakeAuthProvider", async () => ({ provider: new FakeAuthProvider() }));

authProviderContract("SupabaseAuthProvider (Supabase simulado)", async () => ({
  provider: new SupabaseAuthProvider("https://abc.supabase.co", SECRET, fakeSupabase().fetchFn),
}));

describe("SupabaseAuthProvider", () => {
  const setup = () => {
    const supabase = fakeSupabase();
    return { supabase, provider: new SupabaseAuthProvider("https://abc.supabase.co/", SECRET, supabase.fetchFn) };
  };

  it("envía el correo de confirmación al crear y otra vez en cada reintento", async () => {
    const { supabase, provider } = setup();
    const user = input();
    await provider.createUser(user);
    await provider.createUser(user);
    expect(supabase.resent).toEqual([user.email, user.email]);
  });

  it("deleteUser: red caída, 429 o 5xx → AUTH_PROVIDER_UNAVAILABLE; otra respuesta inesperada lanza", async () => {
    const { supabase, provider } = setup();
    supabase.setOverride(() => "network");
    expect(await provider.deleteUser(input().id)).toMatchObject({ ok: false, error: { code: "AUTH_PROVIDER_UNAVAILABLE" } });
    supabase.setOverride(() => new Response("{}", { status: 429 }));
    expect(await provider.deleteUser(input().id)).toMatchObject({ ok: false, error: { code: "AUTH_PROVIDER_UNAVAILABLE" } });
    supabase.setOverride(() => new Response("{}", { status: 401 }));
    await expect(provider.deleteUser(input().id)).rejects.toThrow(/borrar usuario: 401/);
  });

  it("red caída, timeout o 5xx → AUTH_PROVIDER_UNAVAILABLE", async () => {
    const { supabase, provider } = setup();
    supabase.setOverride(() => "network");
    expect(await provider.createUser(input())).toMatchObject({ ok: false, error: { kind: "unavailable" } });
    supabase.setOverride(() => new Response("{}", { status: 503 }));
    expect(await provider.createUser(input())).toMatchObject({ ok: false, error: { kind: "unavailable" } });
  });

  it("si falla el reenvío, el reintento no crea nada nuevo y vuelve a enviar", async () => {
    const { supabase, provider } = setup();
    const user = input();
    supabase.setOverride((path) => (path === "/resend" ? new Response(JSON.stringify({ error_code: "over_email_send_rate_limit" }), { status: 429 }) : undefined));
    expect(await provider.createUser(user)).toMatchObject({ ok: false, error: { code: "AUTH_PROVIDER_UNAVAILABLE" } });
    supabase.setOverride(undefined);
    expect(await provider.createUser(user)).toEqual({ ok: true, value: undefined });
    expect(supabase.resent).toEqual([user.email]);
  });

  it("correo que Supabase no acepta → EMAIL_REJECTED", async () => {
    const { supabase, provider } = setup();
    supabase.setOverride((path) => (path === "/resend" ? new Response(JSON.stringify({ error_code: "email_address_invalid" }), { status: 400 }) : undefined));
    expect(await provider.createUser(input())).toMatchObject({ ok: false, error: { kind: "invalid", code: "EMAIL_REJECTED" } });
  });

  it("una respuesta fuera del contrato (clave mal configurada) lanza, sin datos personales", async () => {
    const supabase = fakeSupabase();
    const provider = new SupabaseAuthProvider("https://abc.supabase.co", "otra-clave", supabase.fetchFn);
    const user = input();
    const error = await provider.createUser(user).catch((e: Error) => e);
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toContain("401");
    expect((error as Error).message).not.toContain(user.email);
  });
});
