import { createHash } from "node:crypto";
import type { AddressFields } from "../../domain/address.js";

/** sha256 del cuerpo con orden de campos fijo: el mismo request da siempre la misma huella. */
export function requestFingerprint(fields: AddressFields): string {
  const canonical = [
    fields.label,
    fields.location.lat,
    fields.location.lng,
    fields.reference,
    fields.street ?? null,
    fields.neighborhood ?? null,
  ];
  return createHash("sha256").update(JSON.stringify(canonical)).digest("hex");
}
