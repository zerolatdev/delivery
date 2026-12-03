import { describe, expect, it } from "vitest";
import { type AccountId, GeoPoint } from "../../../shared-kernel/index.js";
import { type Address, type AddressFields, type AddressId, updateAddress, validateAddressFields } from "./address.js";
import type { CoverageChecker } from "./ports/coverage-checker.js";

const pt = (lat: number, lng: number) => {
  const r = GeoPoint.create(lat, lng);
  if (!r.ok) throw new Error("punto inválido");
  return r.value;
};
const zumba = pt(-4.8686, -79.1325);
const loja = pt(-3.9931, -79.2042);

/** Solo Zumba está en zona; cuenta las consultas. */
function checker() {
  const c = { calls: 0, isInsideServiceArea: async (p: GeoPoint) => (c.calls++, p.equals(zumba)) };
  return c satisfies CoverageChecker;
}

const fields: AddressFields = { label: "  Casa ", location: zumba, reference: "Frente al  parque, casa verde" };

describe("validateAddressFields", () => {
  it("normaliza espacios y deja vacíos los opcionales", async () => {
    expect(await validateAddressFields({ ...fields, street: "  " }, checker())).toEqual({
      ok: true,
      value: { label: "Casa", location: zumba, reference: "Frente al parque, casa verde", street: null, neighborhood: null },
    });
  });

  it.each([
    ["referencia corta", { reference: "abc" }],
    ["etiqueta vacía", { label: "   " }],
    ["calle larga", { street: "x".repeat(101) }],
  ])("rechaza %s con INVALID_ADDRESS", async (_, change) => {
    const result = await validateAddressFields({ ...fields, ...change }, checker());
    expect(!result.ok && result.error.code).toBe("INVALID_ADDRESS");
  });

  it("rechaza un pin fuera de la zona atendida", async () => {
    const result = await validateAddressFields({ ...fields, location: loja }, checker());
    expect(!result.ok && result.error).toMatchObject({ kind: "rule_violation", code: "OUTSIDE_SERVICE_AREA" });
  });
});

describe("updateAddress", () => {
  const current: Address = {
    id: "0195f0a0-0000-7000-8000-0000000000a1" as AddressId,
    accountId: "0195f0a0-0000-7000-8000-0000000000c1" as AccountId,
    label: "Casa",
    location: zumba,
    reference: "Frente al parque",
    street: "Calle 1",
    neighborhood: null,
    isDefault: true,
    createdAt: new Date("2026-12-01T00:00:00Z"),
    deletedAt: null,
  };

  it("aplica cambios parciales sin consultar cobertura si el pin no se movió", async () => {
    const c = checker();
    const result = await updateAddress(current, { label: "Trabajo", street: null }, c);
    expect(result.ok && result.value).toEqual({ ...current, label: "Trabajo", street: null });
    expect(c.calls).toBe(0);
  });

  it("vuelve a validar la cobertura si el pin se movió", async () => {
    const result = await updateAddress(current, { location: loja }, checker());
    expect(!result.ok && result.error.code).toBe("OUTSIDE_SERVICE_AREA");
  });
});
