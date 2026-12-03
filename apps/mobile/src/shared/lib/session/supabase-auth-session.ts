import { type AuthError, createClient, isAuthRetryableFetchError, type SupabaseClient } from "@supabase/supabase-js";
import type { SupabaseConfig } from "../config";
import type { KeyValueStorage } from "../secure-storage/large-secure-store";
import type { AuthSession, PasswordResetResult, SessionState, SignInResult } from "./auth-session";

export class SupabaseAuthSession implements AuthSession {
  private readonly client: SupabaseClient;

  constructor(config: SupabaseConfig, storage: KeyValueStorage) {
    this.client = createClient(config.url, config.publishableKey, {
      auth: { storage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
    });
  }

  async getAccessToken(): Promise<string | null> {
    const { data } = await this.client.auth.getSession();
    return data.session?.access_token ?? null;
  }

  async signIn(email: string, password: string): Promise<SignInResult> {
    const { error } = await this.client.auth.signInWithPassword({ email, password });
    return error ? mapSignInError(error) : "ok";
  }

  async requestPasswordReset(email: string, redirectTo: string): Promise<PasswordResetResult> {
    const { error } = await this.client.auth.resetPasswordForEmail(email, { redirectTo });
    // Solo la falta de red se informa; cualquier otro caso responde igual para no revelar cuentas.
    return error && isAuthRetryableFetchError(error) ? "network" : "ok";
  }

  async signOut(): Promise<void> {
    // "local": borra la sesión del teléfono sin depender de la red.
    await this.client.auth.signOut({ scope: "local" });
  }

  onChange(listener: (state: SessionState) => void): () => void {
    // INITIAL_SESSION llega al suscribirse, con la sesión guardada (o null).
    const { data } = this.client.auth.onAuthStateChange((_event, session) => listener(session ? "signed_in" : "signed_out"));
    return () => data.subscription.unsubscribe();
  }

  setForeground(active: boolean): void {
    if (active) void this.client.auth.startAutoRefresh();
    else void this.client.auth.stopAutoRefresh();
  }
}

export function mapSignInError(error: AuthError): SignInResult {
  if (isAuthRetryableFetchError(error)) return "network";
  if (error.code === "email_not_confirmed") return "email_not_confirmed";
  return "invalid_credentials"; // no distingue correo inexistente de contraseña mala
}
