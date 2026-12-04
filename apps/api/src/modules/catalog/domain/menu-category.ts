import { type Brand, type DomainError, domainError, err, ok, type Result } from "../../../shared-kernel/index.js";
import type { StoreId } from "./store.js";

export type CategoryId = Brand<string, "CategoryId">;
export type InvalidCategory = DomainError<"INVALID_CATEGORY">;
export type CategoryNotFound = DomainError<"CATEGORY_NOT_FOUND">;
export const categoryNotFound = (): CategoryNotFound => domainError("not_found", "CATEGORY_NOT_FOUND", "Categoría no encontrada");

/** Sección del menú («Platos fuertes», «Bebidas»). Sin reglas propias: se oculta en vez de borrarse. */
export interface MenuCategory {
  readonly id: CategoryId;
  readonly storeId: StoreId;
  readonly name: string;
  readonly sortOrder: number;
  readonly visible: boolean;
}

export function defineCategory(input: MenuCategory): Result<MenuCategory, InvalidCategory> {
  const name = input.name.trim().replace(/\s+/g, " ");
  if (name.length < 1 || name.length > 50) return err(domainError("invalid", "INVALID_CATEGORY", "Nombre: 1-50 caracteres"));
  if (!Number.isInteger(input.sortOrder) || input.sortOrder < 0) {
    return err(domainError("invalid", "INVALID_CATEGORY", "Orden: entero no negativo"));
  }
  return ok({ ...input, name });
}
