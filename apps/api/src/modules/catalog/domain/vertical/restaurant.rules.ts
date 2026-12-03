import { domainError, err, ok, type Result } from "../../../../shared-kernel/index.js";
import type { CatalogVerticalRules, InvalidProduct, ProductAttributes } from "./catalog-vertical-rules.js";

const DIETARY = new Set(["vegetarian", "vegan", "gluten_free"]);
const invalid = (message: string): InvalidProduct => domainError("invalid", "INVALID_PRODUCT", message);

/** Restaurante: nivel de picante (0-3) y etiquetas de dieta. Sin receta ni restricción de edad. */
export class RestaurantRules implements CatalogVerticalRules {
  readonly vertical = "restaurant" as const;

  validateAttributes(raw: ProductAttributes): Result<ProductAttributes, InvalidProduct> {
    const { spicyLevel, dietary, ...unknown } = raw;
    const extra = Object.keys(unknown);
    if (extra.length > 0) return err(invalid(`Atributos no admitidos: ${extra.join(", ")}`));
    const attributes: Record<string, unknown> = {};
    if (spicyLevel !== undefined) {
      if (!Number.isInteger(spicyLevel) || (spicyLevel as number) < 0 || (spicyLevel as number) > 3) {
        return err(invalid("spicyLevel: entero de 0 a 3"));
      }
      attributes.spicyLevel = spicyLevel;
    }
    if (dietary !== undefined) {
      const valid = Array.isArray(dietary) && dietary.every((d) => typeof d === "string" && DIETARY.has(d));
      if (!valid || new Set(dietary).size !== dietary.length) return err(invalid("dietary: vegetarian, vegan o gluten_free, sin repetir"));
      attributes.dietary = [...dietary].sort();
    }
    return ok(attributes);
  }
}
