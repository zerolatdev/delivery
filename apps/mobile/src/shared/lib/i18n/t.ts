import { es, type MessageKey } from "./es";

export type MessageParams = Record<string, string | number>;

/** Texto de la app en español. Solo hay un idioma; si se agrega otro, aquí se elige el diccionario. */
export function t(key: MessageKey, params?: MessageParams): string {
  return params ? interpolate(es[key], params) : es[key];
}

export function interpolate(template: string, params: MessageParams): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (name in params ? String(params[name]) : match));
}
