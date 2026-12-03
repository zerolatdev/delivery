/** Clase semántica del fallo. El dominio no conoce status HTTP: platform/http hace el mapeo. */
export type ErrorKind =
  | "invalid" // dato mal formado según una regla de dominio
  | "not_found"
  | "conflict" // choca con el estado actual (p. ej. ya existe)
  | "rule_violation" // bien formado pero prohibido por el negocio
  | "forbidden"
  | "unavailable"; // dependencia externa caída (Supabase, pasarela)

export interface DomainError<C extends string = string> {
  readonly kind: ErrorKind;
  /** Estable, en SCREAMING_SNAKE; la app lo conoce por packages/shared. */
  readonly code: C;
  /** Para logs y desarrollo. Sin datos personales. */
  readonly message: string;
}

export const domainError = <C extends string>(kind: ErrorKind, code: C, message: string): DomainError<C> => ({
  kind,
  code,
  message,
});
