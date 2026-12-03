import type { PipeTransform } from "@nestjs/common";
import type { z } from "zod";
import { domainError } from "../../shared-kernel/index.js";
import { DomainHttpError } from "./result-http.js";

/** Valida el body con el esquema Zod de packages/shared (única fuente del contrato). */
export class ZodBody<S extends z.ZodType> implements PipeTransform<unknown, z.infer<S>> {
  constructor(private readonly schema: S) {}

  transform(value: unknown): z.infer<S> {
    const result = this.schema.safeParse(value);
    if (result.success) return result.data;
    // Solo los nombres de los campos: los valores pueden ser datos personales o contraseñas.
    const fields = [...new Set(result.error.issues.map((issue) => issue.path.join(".") || "(body)"))];
    throw new DomainHttpError(domainError("invalid", "VALIDATION_FAILED", `Campos inválidos: ${fields.join(", ")}`));
  }
}
