export type ApiErrorKind = "network" | "timeout" | "http" | "contract";

export class ApiError extends Error {
  constructor(
    readonly kind: ApiErrorKind,
    /** null si la petición nunca llegó al servidor. */
    readonly status: number | null,
    message: string,
    /** Cuerpo de la respuesta ya parseado como JSON, si lo hubo. */
    readonly body?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }

  /** Reintentar tiene sentido: sin red, sin respuesta, 408, 429 o 5xx. */
  get transient(): boolean {
    if (this.kind === "network" || this.kind === "timeout") return true;
    return this.status === 408 || this.status === 429 || (this.status !== null && this.status >= 500);
  }
}

/** Código de negocio del cuerpo problem+json (p. ej. "INVALID_PHONE"), o null. */
export function problemCode(error: unknown): string | null {
  if (!(error instanceof ApiError) || typeof error.body !== "object" || error.body === null) return null;
  const code = (error.body as { code?: unknown }).code;
  return typeof code === "string" ? code : null;
}
