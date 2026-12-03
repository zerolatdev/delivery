import type { AuthSession, PasswordResetResult, SessionState, SignInResult } from "./auth-session";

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

  async signOut(): Promise<void> {
    this.set(null);
  }

  onChange(listener: (state: SessionState) => void): () => void {
    this.listeners.add(listener);
    listener(this.token ? "signed_in" : "signed_out");
    return () => this.listeners.delete(listener);
  }

  setForeground(active: boolean): void {
    this.foreground = active;
  }

  private set(token: string | null) {
    this.token = token;
    for (const listener of this.listeners) listener(token ? "signed_in" : "signed_out");
  }
}
