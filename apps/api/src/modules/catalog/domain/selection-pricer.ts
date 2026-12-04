import type { Money } from "../../../shared-kernel/index.js";
import type { Product } from "./product.js";
import type { StoreId } from "./store.js";

/** Lo que el cliente eligió en una línea del carrito. */
export interface SelectionLine {
  readonly productId: string;
  readonly quantity: number;
  readonly optionIds: readonly string[];
  readonly note?: string | null;
}

export type SelectionIssueCode = "PRODUCT_NOT_FOUND" | "PRODUCT_UNAVAILABLE" | "OPTION_UNAVAILABLE" | "INVALID_OPTION_SELECTION";

export interface SelectionIssue {
  readonly lineIndex: number;
  readonly code: SelectionIssueCode;
  readonly message: string;
}

/** Copia de nombre y precios vigentes; el pedido la congela. */
export interface PricedSelection {
  readonly productId: string;
  readonly name: string;
  readonly unitPrice: Money;
  readonly options: readonly { readonly optionId: string; readonly name: string; readonly priceDelta: Money }[];
  readonly quantity: number;
  readonly note: string | null;
}

export interface SelectionPricing {
  /** Solo las líneas válidas, en el orden del carrito. */
  readonly lines: readonly PricedSelection[];
  /** Todos los problemas juntos, para que la app los muestre de una vez. */
  readonly issues: readonly SelectionIssue[];
}

function priceLine(product: Product, line: SelectionLine, lineIndex: number, issues: SelectionIssue[]): PricedSelection | null {
  const issue = (code: SelectionIssueCode, message: string) => issues.push({ lineIndex, code, message });
  const before = issues.length;
  if (!product.available) issue("PRODUCT_UNAVAILABLE", `«${product.name}» está agotado`);

  const chosen = new Set(line.optionIds);
  if (chosen.size !== line.optionIds.length) issue("INVALID_OPTION_SELECTION", "Opciones repetidas");
  const known = new Set(product.optionGroups.flatMap((g) => g.options.map((o) => o.id as string)));
  if ([...chosen].some((id) => !known.has(id))) issue("INVALID_OPTION_SELECTION", "Opción que no pertenece al producto");

  const options: PricedSelection["options"][number][] = [];
  for (const group of product.optionGroups) {
    const picked = group.options.filter((o) => chosen.has(o.id));
    if (picked.length < group.minSelect || picked.length > group.maxSelect) {
      const range = group.minSelect === group.maxSelect ? `${group.minSelect}` : `de ${group.minSelect} a ${group.maxSelect}`;
      issue("INVALID_OPTION_SELECTION", `«${group.name}»: elige ${range}`);
    }
    for (const option of picked) {
      if (!option.available) issue("OPTION_UNAVAILABLE", `«${option.name}» está agotado`);
      options.push({ optionId: option.id, name: option.name, priceDelta: option.priceDelta });
    }
  }
  if (issues.length > before) return null;
  return {
    productId: product.id,
    name: product.name,
    unitPrice: product.price,
    options,
    quantity: line.quantity,
    note: line.note?.trim() || null,
  };
}

/**
 * Valida y cotiza el carrito contra el menú vigente del comercio. Las opciones salen en el orden
 * del menú (grupo y luego opción), no en el que llegaron.
 */
export function priceSelection(storeId: StoreId, products: readonly Product[], lines: readonly SelectionLine[]): SelectionPricing {
  const byId = new Map(products.filter((p) => p.storeId === storeId && p.archivedAt === null).map((p) => [p.id as string, p]));
  const issues: SelectionIssue[] = [];
  const priced: PricedSelection[] = [];
  lines.forEach((line, lineIndex) => {
    const product = byId.get(line.productId);
    if (!product) {
      issues.push({ lineIndex, code: "PRODUCT_NOT_FOUND", message: "El producto ya no está en el menú" });
      return;
    }
    const result = priceLine(product, line, lineIndex, issues);
    if (result) priced.push(result);
  });
  return { lines: priced, issues };
}
