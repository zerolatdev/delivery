import type { Vertical } from "@delivery/shared";
import type { CatalogVerticalRules } from "./catalog-vertical-rules.js";

/** Un rubro nuevo = una clase nueva registrada en catalog.module.ts; nada de `if (vertical === ...)`. */
export class VerticalRulesRegistry {
  private readonly byVertical: ReadonlyMap<Vertical, CatalogVerticalRules>;

  constructor(rules: readonly CatalogVerticalRules[]) {
    this.byVertical = new Map(rules.map((r) => [r.vertical, r]));
  }

  for(vertical: Vertical): CatalogVerticalRules {
    const rules = this.byVertical.get(vertical);
    // Un comercio de un rubro sin reglas registradas es un error de configuración, no de negocio.
    if (!rules) throw new Error(`Sin reglas de catálogo para el rubro ${vertical}`);
    return rules;
  }
}
