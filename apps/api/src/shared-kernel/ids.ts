import type { Brand } from "./brand.js";

// Solo IDs usados por varios módulos. AddressId, OrderId… viven en el dominio de su módulo.
export type AccountId = Brand<string, "AccountId">;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** `accounts.id` = id del usuario en Supabase Auth (UUID). */
export function parseAccountId(raw: string): AccountId | null {
  return UUID.test(raw) ? (raw.toLowerCase() as AccountId) : null;
}
