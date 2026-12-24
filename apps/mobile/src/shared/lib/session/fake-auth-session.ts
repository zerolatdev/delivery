import type { AuthSession, CallbackResult, PasswordResetResult, SessionState, SetPasswordResult, SignInResult } from "./auth-session";

/** Sesión en memoria para pruebas y previews. */
export class FakeAuthSession implements AuthSession {
  token: string | null = null;
  nextSignIn: SignInResult = "ok";
  foreground = true;
  private readonly listeners = new Set<(state: SessionState) => void>();

  async getAccessToken(): Promise<string | null> {
    return this.token;
  }

  async signIn(): Promise<SignInResult> {
    if (this.nextSignIn === "ok") this.set("fake-token");
    return this.nextSignIn;
  }

  readonly passwordResets: string[] = [];

  async requestPasswordReset(email: string): Promise<PasswordResetResult> {
    this.passwordResets.push(email);
    return "ok";
  }

  email: string | null = "ana@example.com";

  async completeFromUrl(): Promise<CallbackResult> {
    if (this.token) return "session_exists";
    this.passwordRequired = true;
    this.set("fake-token");
    return "ok";
  }

  async currentEmail(): Promise<string | null> {
    return this.token ? this.email : null;
  }

  accountId = "a1";

  async currentAccountId(): Promise<string | null> {
    return this.token ? this.accountId : null;
  }

  async setPassword(): Promise<SetPasswordResult> {
    this.passwordRequired = false;
    this.set(this.token);
    return "ok";
  }

  private passwordRequired = false;

  async signOut(): Promise<void> {
    this.set(null);
  }

  onChange(listener: (state: SessionState) => void): () => void {
    this.listeners.add(listener);
    listener(this.state());
    return () => this.listeners.delete(listener);
  }

  setForeground(active: boolean): void {
    this.foreground = active;
  }

  private set(token: string | null) {
    this.token = token;
    for (const listener of this.listeners) listener(this.state());
  }

  private state(): SessionState {
    return !this.token ? "signed_out" : this.passwordRequired ? "password_required" : "signed_in";
  }
}
