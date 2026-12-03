import {
  type AccountId,
  type Brand,
  type DomainError,
  domainError,
  err,
  type GeoPoint,
  ok,
  type Result,
} from "../../../shared-kernel/index.js";
import type { CoverageChecker } from "./ports/coverage-checker.js";

export type AddressId = Brand<string, "AddressId">;

/** Dirección informal: pin en el mapa + referencia escrita; calle y barrio opcionales. */
export interface Address {
  readonly id: AddressId;
  readonly accountId: AccountId;
  readonly label: string;
  readonly location: GeoPoint;
  readonly reference: string;
  readonly street: string | null;
  readonly neighborhood: string | null;
  readonly isDefault: boolean;
  readonly createdAt: Date;
  /** Borrado lógico; los datos se eliminan de verdad al borrar la cuenta. */
  readonly deletedAt: Date | null;
}

export type InvalidAddress = DomainError<"INVALID_ADDRESS">;
export type AddressOutsideServiceArea = DomainError<"OUTSIDE_SERVICE_AREA">;
export type AddressError = InvalidAddress | AddressOutsideServiceArea;

export interface AddressFields {
  readonly label: string;
  readonly location: GeoPoint;
  readonly reference: string;
  readonly street?: string | null;
  readonly neighborhood?: string | null;
}

const invalid = (message: string): InvalidAddress => domainError("invalid", "INVALID_ADDRESS", message);
const clean = (raw: string) => raw.trim().replace(/\s+/g, " ");

function text(raw: string, min: number, max: number, what: string): Result<string, InvalidAddress> {
  const value = clean(raw);
  return value.length >= min && value.length <= max ? ok(value) : err(invalid(`${what}: ${min}-${max} caracteres`));
}

function optional(raw: string | null | undefined, what: string): Result<string | null, InvalidAddress> {
  if (raw == null || clean(raw) === "") return ok(null);
  return text(raw, 1, 100, what);
}

/** Valida y normaliza los campos y exige que el pin esté en zona atendida. */
export async function validateAddressFields(
  fields: AddressFields,
  coverage: CoverageChecker,
): Promise<Result<AddressFields, AddressError>> {
  const label = text(fields.label, 1, 30, "Etiqueta");
  if (!label.ok) return label;
  const reference = text(fields.reference, 5, 200, "Referencia");
  if (!reference.ok) return reference;
  const street = optional(fields.street, "Calle");
  if (!street.ok) return street;
  const neighborhood = optional(fields.neighborhood, "Barrio");
  if (!neighborhood.ok) return neighborhood;
  if (!(await coverage.isInsideServiceArea(fields.location))) {
    return err(domainError("rule_violation", "OUTSIDE_SERVICE_AREA", "Todavía no llegamos a esa zona"));
  }
  return ok({
    label: label.value,
    location: fields.location,
    reference: reference.value,
    street: street.value,
    neighborhood: neighborhood.value,
  });
}

/** Cambios parciales. Solo se vuelve a consultar la cobertura si el pin se movió. */
export async function updateAddress(
  current: Address,
  changes: Partial<AddressFields>,
  coverage: CoverageChecker,
): Promise<Result<Address, AddressError>> {
  const merged: AddressFields = {
    label: changes.label ?? current.label,
    location: changes.location ?? current.location,
    reference: changes.reference ?? current.reference,
    street: changes.street === undefined ? current.street : changes.street,
    neighborhood: changes.neighborhood === undefined ? current.neighborhood : changes.neighborhood,
  };
  const moved = !merged.location.equals(current.location);
  const checker: CoverageChecker = moved ? coverage : { isInsideServiceArea: async () => true };
  const valid = await validateAddressFields(merged, checker);
  if (!valid.ok) return valid;
  return ok({ ...current, ...valid.value, street: valid.value.street ?? null, neighborhood: valid.value.neighborhood ?? null });
}
