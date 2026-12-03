import type { Vertical } from "@delivery/shared";
import type { DomainError, Result } from "../../../../shared-kernel/index.js";

export type ProductAttributes = Readonly<Record<string, unknown>>;
export type InvalidProduct = DomainError<"INVALID_PRODUCT">;

/** Lo que cambia por rubro en el catálogo (Strategy, regla 8). Restaurante hoy; farmacia o ferretería después. */
export interface CatalogVerticalRules {
  readonly vertical: Vertical;
  /** Valida y normaliza los atributos propios del rubro (JSONB del producto). */
  validateAttributes(raw: ProductAttributes): Result<ProductAttributes, InvalidProduct>;
}
