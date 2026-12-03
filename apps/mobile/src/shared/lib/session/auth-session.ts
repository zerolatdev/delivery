export type SessionState = "signed_in" | "signed_out";

export type SignInResult = "ok" | "invalid_credentials" | "email_not_confirmed" | "network";

/** Sesión del usuario (proveedor: Supabase Auth). Las features no ven supabase-js. */
export interface AuthSession {
  /** Token vigente para el API, o null sin sesión. Supabase lo refresca antes de vencer. */
  getAccessToken(): Promise<string | null>;
  signIn(email: string, password: string): Promise<SignInResult>;
  /** Cierra la sesión local aunque no haya red. */
  signOut(): Promise<void>;
  /** Avisa el estado actual al suscribirse y cada cambio después. */
  onChange(listener: (state: SessionState) => void): () => void;
  /** Refresco automático solo con la app en primer plano (recomendación de Supabase para RN). */
  setForeground(active: boolean): void;
}
