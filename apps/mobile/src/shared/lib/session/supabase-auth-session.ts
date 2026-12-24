import { type AuthError, createClient, isAuthRetryableFetchError, type SupabaseClient } from "@supabase/supabase-js";
import type { SupabaseConfig } from "../config";
import type { KeyValueStorage } from "../secure-storage/large-secure-store";
import { parseAuthCallback } from "./auth-callback";
import type {
  AuthSession,
  CallbackResult,
  PasswordResetResult,
  SessionState,
  SetPasswordResult,
  SignInResult,
} from "./auth-session";

export class SupabaseAuthSession implements AuthSession {
  private readonly client: SupabaseClient;
  /** En memoria: si la app se cierra antes, la persona usa "¿Olvidaste tu contraseña?". */
  private passwordRequired = false;
  private accountId: string | null = null;
  private readonly listeners = new Set<() => void>();

  constructor(config: SupabaseConfig, storage: KeyValueStorage) {
    this.client = createClient(config.url, config.publishableKey, {
      // PKCE: los enlaces de correo traen un código de un solo uso, nunca tokens de sesión.
      auth: { storage, flowType: "pkce", autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
    });
    this.client.auth.onAuthStateChange((event, session) => {
      if (session) this.accountId = session.user.id;
      else if (event === "SIGNED_OUT") this.accountId = null;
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

  async completeFromUrl(url: string): Promise<CallbackResult> {
    const callback = parseAuthCallback(url);
    if (callback.kind === "error") return callback.code === "otp_expired" ? "expired" : "invalid";
    if (callback.kind === "none") return "invalid";
    // Un enlace ajeno (p. ej. la confirmación de otra cuenta) no reemplaza la sesión actual.
    if ((await this.client.auth.getSession()).data.session) return "session_exists";
    // Confirmación (#29: la cuenta no tiene contraseña) o recuperación: hay que elegir una.
    // Se fija antes de crear la sesión para que el primer aviso de cambio ya diga password_required.
    this.passwordRequired = true;
    const { error } =
      callback.kind === "code"
        ? await this.client.auth.exchangeCodeForSession(callback.code)
        : await this.client.auth.verifyOtp({ token_hash: callback.tokenHash, type: callback.type });
    if (error) {
      this.passwordRequired = false;
      return isAuthRetryableFetchError(error) ? "network" : "invalid";
    }
    return "ok";
  }

  async currentEmail(): Promise<string | null> {
    const { data } = await this.client.auth.getSession();
    return data.session?.user.email ?? null;
  }

  async currentAccountId(): Promise<string | null> {
    // getSession() responde null si el token venció y no hay red para renovarlo.
    if (this.accountId) return this.accountId;
    const { data } = await this.client.auth.getSession();
    return data.session?.user.id ?? null;
  }

  async setPassword(password: string): Promise<SetPasswordResult> {
    const { error } = await this.client.auth.updateUser({ password });
    if (error) return isAuthRetryableFetchError(error) ? "network" : "weak_password";
    this.passwordRequired = false;
    this.notify();
    return "ok";
  }

  async signOut(): Promise<void> {
    this.passwordRequired = false;
    // "local": borra la sesión del teléfono sin depender de la red.
    await this.client.auth.signOut({ scope: "local" });
  }

  onChange(listener: (state: SessionState) => void): () => void {
    let hasSession = false;
    const emit = () => listener(!hasSession ? "signed_out" : this.passwordRequired ? "password_required" : "signed_in");
    // INITIAL_SESSION llega al suscribirse, con la sesión guardada (o null).
    const { data } = this.client.auth.onAuthStateChange((_event, session) => {
      hasSession = session !== null;
      emit();
    });
    this.listeners.add(emit);
    return () => {
      this.listeners.delete(emit);
      data.subscription.unsubscribe();
    };
  }

  private notify() {
    for (const emit of this.listeners) emit();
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
