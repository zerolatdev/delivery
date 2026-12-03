interface PgErrorLike {
  code?: unknown;
  constraint?: unknown; // PGlite
  constraint_name?: unknown; // postgres-js
  cause?: unknown;
}

/**
 * ¿El error (o alguna de sus causas) es una violación de unicidad de Postgres (23505)?
 * Drizzle envuelve el error del driver en `cause`; no se importan clases de ningún driver.
 */
export function isUniqueViolation(error: unknown, constraint?: string): boolean {
  for (let e = error as PgErrorLike | undefined, depth = 0; e && typeof e === "object" && depth < 5; e = e.cause as PgErrorLike, depth++) {
    if (e.code === "23505") return constraint === undefined || (e.constraint ?? e.constraint_name) === constraint;
  }
  return false;
}
