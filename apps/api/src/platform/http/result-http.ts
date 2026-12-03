import { HttpStatus } from "@nestjs/common";
import type { DomainError, ErrorKind, Result } from "../../shared-kernel/index.js";

// El único mapeo ErrorKind → status HTTP del API.
const STATUS: Record<ErrorKind, number> = {
  invalid: HttpStatus.BAD_REQUEST,
  not_found: HttpStatus.NOT_FOUND,
  conflict: HttpStatus.CONFLICT,
  rule_violation: HttpStatus.UNPROCESSABLE_ENTITY,
  forbidden: HttpStatus.FORBIDDEN,
  unavailable: HttpStatus.SERVICE_UNAVAILABLE,
};

export class DomainHttpError extends Error {
  constructor(readonly error: DomainError) {
    super(error.message);
    this.name = "DomainHttpError";
  }

  get status(): number {
    return STATUS[this.error.kind];
  }
}

/** Para controladores: devuelve el valor o lanza un error que el filtro traduce a problem+json. */
export function unwrapOrThrow<T>(result: Result<T, DomainError>): T {
  if (result.ok) return result.value;
  throw new DomainHttpError(result.error);
}
