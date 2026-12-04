import { type Brand, type DomainError, domainError, err, type Money, ok, type Result } from "../../../shared-kernel/index.js";
import type { CategoryId } from "./menu-category.js";
import type { StoreId } from "./store.js";
import type { CatalogVerticalRules, InvalidProduct, ProductAttributes } from "./vertical/catalog-vertical-rules.js";

export type ProductId = Brand<string, "ProductId">;
export type OptionGroupId = Brand<string, "OptionGroupId">;
export type OptionId = Brand<string, "OptionId">;

export type ProductNotFound = DomainError<"PRODUCT_NOT_FOUND">;
export const productNotFound = (): ProductNotFound => domainError("not_found", "PRODUCT_NOT_FOUND", "Producto no encontrado");

export interface Option {
  readonly id: OptionId;
  readonly name: string;
  /** Recargo sobre el precio del producto; nunca negativo. */
  readonly priceDelta: Money;
  readonly available: boolean;
}

/** «Tamaño» (elige 1), «Extras» (0 a 3). Invariante: 0 ≤ min ≤ max ≤ opciones. */
export interface OptionGroup {
  readonly id: OptionGroupId;
  readonly name: string;
  readonly minSelect: number;
  readonly maxSelect: number;
  readonly options: readonly Option[];
}

/** Raíz del menú. No se borra: se archiva (los pedidos guardan su propia copia de nombre y precio). */
export interface Product {
  readonly id: ProductId;
  readonly storeId: StoreId;
  readonly categoryId: CategoryId;
  readonly name: string;
  readonly description: string | null;
  readonly price: Money;
  readonly available: boolean;
  readonly attributes: ProductAttributes;
  readonly optionGroups: readonly OptionGroup[];
  readonly sortOrder: number;
  readonly archivedAt: Date | null;
}

const invalid = (message: string): InvalidProduct => domainError("invalid", "INVALID_PRODUCT", message);
const clean = (raw: string) => raw.trim().replace(/\s+/g, " ");
const inRange = (n: number, min: number, max: number) => Number.isInteger(n) && n >= min && n <= max;

function validateGroups(groups: readonly OptionGroup[]): Result<OptionGroup[], InvalidProduct> {
  if (groups.length > 10) return err(invalid("Hasta 10 grupos de opciones"));
  const ids = new Set<string>();
  const result: OptionGroup[] = [];
  for (const group of groups) {
    const name = clean(group.name);
    if (name.length < 1 || name.length > 60) return err(invalid("Nombre del grupo: 1-60 caracteres"));
    const count = group.options.length;
    if (count < 1 || count > 20) return err(invalid(`«${name}»: de 1 a 20 opciones`));
    if (!inRange(group.minSelect, 0, group.maxSelect) || !inRange(group.maxSelect, 1, count)) {
      return err(invalid(`«${name}»: debe cumplirse 0 ≤ mínimo ≤ máximo ≤ ${count}`));
    }
    const options: Option[] = [];
    for (const option of group.options) {
      const optionName = clean(option.name);
      if (optionName.length < 1 || optionName.length > 60) return err(invalid("Nombre de la opción: 1-60 caracteres"));
      options.push({ ...option, name: optionName });
    }
    for (const id of [group.id, ...options.map((o) => o.id)]) {
      if (ids.has(id)) return err(invalid("Ids de grupos y opciones repetidos"));
      ids.add(id);
    }
    result.push({ ...group, name, options });
  }
  return ok(result);
}

/** Valida y normaliza un producto completo (alta o reemplazo) con las reglas del rubro del comercio. */
export function defineProduct(input: Product, rules: CatalogVerticalRules): Result<Product, InvalidProduct> {
  const name = clean(input.name);
  if (name.length < 2 || name.length > 80) return err(invalid("Nombre: 2-80 caracteres"));
  const description = input.description == null ? "" : clean(input.description);
  if (description.length > 300) return err(invalid("Descripción: hasta 300 caracteres"));
  if (!inRange(input.sortOrder, 0, 10_000)) return err(invalid("Orden: 0-10000"));
  const attributes = rules.validateAttributes(input.attributes);
  if (!attributes.ok) return attributes;
  const optionGroups = validateGroups(input.optionGroups);
  if (!optionGroups.ok) return optionGroups;
  return ok({ ...input, name, description: description || null, attributes: attributes.value, optionGroups: optionGroups.value });
}

export const setProductAvailability = (product: Product, available: boolean): Product => ({ ...product, available });

/** Idempotente: archivar uno ya archivado conserva la fecha original. */
export const archiveProduct = (product: Product, now: Date): Product => ({ ...product, archivedAt: product.archivedAt ?? now });
