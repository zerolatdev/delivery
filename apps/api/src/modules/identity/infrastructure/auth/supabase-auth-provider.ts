import { type AccountId, type DomainError, domainError, err, ok, type Result } from "../../../../shared-kernel/index.js";
import type { Email } from "../../domain/email.js";
import type { AuthProvider, AuthProviderError } from "../../domain/ports/auth-provider.js";

interface SupabaseResponse {
  status: number;
  body: { error_code?: string; msg?: string; email?: string };
}

const unavailable = () =>
  err(domainError("unavailable", "AUTH_PROVIDER_UNAVAILABLE", "Supabase Auth no respondió"));
const conflict = () =>
  err(domainError("conflict", "EMAIL_ALREADY_REGISTERED", "El correo pertenece a otro usuario"));
const emailRejected = () => err(domainError("invalid", "EMAIL_REJECTED", "Supabase rechazó el correo"));

/**
 * Supabase Auth por su API REST (spike #11): `POST /admin/users` con id fijo y `email_confirm: false`,
 * luego `POST /resend type=signup` para que Supabase envíe el correo de confirmación.
 * El usuario se crea sin contraseña (ver AuthProvider). Nunca registra ni devuelve el correo en los errores.
 */
export class SupabaseAuthProvider implements AuthProvider {
  private readonly baseUrl: string;

  constructor(
    supabaseUrl: string,
    private readonly secretKey: string,
    private readonly fetchFn: typeof fetch = fetch,
    private readonly timeoutMs = 5_000,
  ) {
    this.baseUrl = `${supabaseUrl.replace(/\/+$/, "")}/auth/v1`;
  }

  async createUser(input: { id: AccountId; email: Email }): Promise<Result<void, AuthProviderError>> {
    const { id, email } = input;
    // Sin contraseña: la persona la elige tras confirmar el correo.
    const created = await this.request("POST", "/admin/users", { id, email, email_confirm: false });
    if (!created) return unavailable();

    if (created.status >= 300) {
      const { error_code: code, msg = "" } = created.body;
      if (code === "email_exists") {
        // Reintento del mismo registro, o el correo es de otro usuario.
        const existing = await this.request("GET", `/admin/users/${id}`);
        if (!existing) return unavailable();
        if (existing.status !== 200 || existing.body.email !== email) return conflict();
      } else if (created.status === 500 && msg.includes("23505")) {
        return conflict(); // el id ya existe con otro correo: Supabase devuelve el error crudo de Postgres
      } else if (code === "email_address_invalid" || code === "email_address_not_authorized") {
        return emailRejected();
      } else if (created.status === 429 || created.status >= 500) {
        return unavailable();
      } else {
        throw unexpected("crear usuario", created);
      }
    }
    return this.sendConfirmation(email);
  }

  async deleteUser(id: AccountId): Promise<Result<void, DomainError<"AUTH_PROVIDER_UNAVAILABLE">>> {
    const res = await this.request("DELETE", `/admin/users/${id}`);
    if (!res || res.status === 429 || res.status >= 500) return unavailable();
    if (res.status < 300 || res.status === 404) return ok(undefined); // 404: ya borrado (reintento)
    throw unexpected("borrar usuario", res);
  }

  private async sendConfirmation(email: Email): Promise<Result<void, AuthProviderError>> {
    const sent = await this.request("POST", "/resend", { type: "signup", email });
    if (!sent || sent.status === 429 || sent.status >= 500) return unavailable();
    if (sent.status < 300) return ok(undefined);
    if (sent.body.error_code === "email_address_invalid") return emailRejected();
    throw unexpected("reenviar confirmación", sent);
  }

  /** null si no hubo respuesta (red caída o timeout). */
  private async request(method: string, path: string, body?: unknown): Promise<SupabaseResponse | null> {
    try {
      const res = await this.fetchFn(this.baseUrl + path, {
        method,
        headers: { apikey: this.secretKey, Authorization: `Bearer ${this.secretKey}`, "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      return { status: res.status, body: (await res.json().catch(() => ({}))) as SupabaseResponse["body"] };
    } catch {
      return null;
    }
  }
}

// Una respuesta que no está en el contrato (p. ej. 401 por clave mal configurada) es un bug, no un caso de negocio.
function unexpected(step: string, res: SupabaseResponse): Error {
  return new Error(`Supabase Auth respondió algo inesperado al ${step}: ${res.status} ${res.body.error_code ?? ""}`);
}
