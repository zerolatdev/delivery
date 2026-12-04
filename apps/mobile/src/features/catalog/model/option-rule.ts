import type { LocalizedText } from "./store-status";

/** Cómo se explica un grupo de opciones: «Elige 1», «Opcional, hasta 3», «Elige de 1 a 2». */
export function optionRule(group: { minSelect: number; maxSelect: number }): LocalizedText {
  const { minSelect: min, maxSelect: max } = group;
  if (min === 0) return { key: "catalog.options.upTo", params: { max: String(max) } };
  if (min === max) return { key: "catalog.options.exactly", params: { count: String(min) } };
  return { key: "catalog.options.between", params: { min: String(min), max: String(max) } };
}
