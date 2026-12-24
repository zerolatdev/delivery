/** `password_required`: entró por un enlace de correo y debe elegir contraseña antes de seguir. */
export type SessionState = "signed_in" | "signed_out" | "password_required";

export type SignInResult = "ok" | "invalid_credentials" | "email_not_confirmed" | "network";

export type PasswordResetResult = "ok" | "network";

/** `session_exists`: ya hay una sesión; un enlace no la reemplaza (evita entrar a una cuenta ajena). */
export type CallbackResult = "ok" | "expired" | "invalid" | "network" | "session_exists";

export type SetPasswordResult = "ok" | "weak_password" | "network";

/** Sesión del usuario (proveedor: Supabase Auth). Las features no ven supabase-js. */
export interface AuthSession {
  /** Token vigente para el API, o null sin sesión. Supabase lo refresca antes de vencer. */
  getAccessToken(): Promise<string | null>;
  signIn(email: string, password: string): Promise<SignInResult>;
  /**
   * Envía el correo para elegir una contraseña nueva; el enlace vuelve a la app en `redirectTo`.
   * Responde "ok" exista o no el correo (no revela cuentas).
   */
  requestPasswordReset(email: string, redirectTo: string): Promise<PasswordResetResult>;
  /** Crea la sesión desde el enlace del correo (confirmación o recuperación). */
  completeFromUrl(url: string): Promise<CallbackResult>;
  /** Correo de la cuenta con sesión, para que la persona vea a qué cuenta entró. */
  currentEmail(): Promise<string | null>;
  /**
   * Id de la cuenta con sesión, o null. No depende de la red: sin señal y con el token vencido
   * sigue respondiendo (la cola offline lo necesita).
   */
  currentAccountId(): Promise<string | null>;
  /** Fija la contraseña de la cuenta con sesión; sale de `password_required`. */
  setPassword(password: string): Promise<SetPasswordResult>;
  /** Cierra la sesión local aunque no haya red. */
  signOut(): Promise<void>;
  /** Avisa el estado actual al suscribirse y cada cambio después. */
  onChange(listener: (state: SessionState) => void): () => void;
  /** Refresco automático solo con la app en primer plano (recomendación de Supabase para RN). */
  setForeground(active: boolean): void;
}
