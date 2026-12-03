import { describe, expect, it } from "vitest";
import type { AccountId } from "../../../shared-kernel/index.js";
import { type CustomerProfile, updateProfile, validateProfileData } from "./customer-profile.js";
import { type PhoneEc, parsePhoneEc } from "./phone-ec.js";

describe("parsePhoneEc", () => {
  it.each([
    ["0991234567", "+593991234567"],
    ["099 123 4567", "+593991234567"],
    ["099-123-4567", "+593991234567"],
    ["+593991234567", "+593991234567"],
    ["593991234567", "+593991234567"],
  ])("%s → %s", (raw, expected) => expect(parsePhoneEc(raw)).toEqual({ ok: true, value: expected }));

  it.each(["072345678", "+59372345678", "09912345", "09912345678", "0891234567", "+57 3001234567", "abc"])(
    "rechaza %j (fijo, longitud o país)",
    (raw) => expect(parsePhoneEc(raw)).toMatchObject({ ok: false, error: { code: "INVALID_PHONE", kind: "invalid" } }),
  );
});

describe("validateProfileData", () => {
  it("normaliza nombre y teléfono", () => {
    expect(validateProfileData({ fullName: "  Ana   Pérez ", phone: "0991234567" })).toEqual({
      ok: true,
      value: { fullName: "Ana Pérez", phone: "+593991234567" },
    });
  });
  it("rechaza un nombre de un carácter", () => {
    expect(validateProfileData({ fullName: " A ", phone: "0991234567" })).toMatchObject({ error: { code: "INVALID_FULL_NAME" } });
  });
});

describe("updateProfile", () => {
  const accountId = "0195f0a0-0000-7000-8000-000000000001" as AccountId;
  const verifiedAt = new Date("2026-12-03T10:00:00Z");
  const current: CustomerProfile = { accountId, fullName: "Ana Pérez", phone: "+593991234567" as PhoneEc, phoneVerifiedAt: verifiedAt };

  it("cambia solo el nombre y conserva el celular verificado", () => {
    expect(updateProfile(accountId, current, { fullName: "Ana María Pérez" })).toEqual({
      ok: true,
      value: { ...current, fullName: "Ana María Pérez" },
    });
  });
  it("el mismo celular escrito distinto sigue verificado", () => {
    expect(updateProfile(accountId, current, { phone: "099 123 4567" })).toMatchObject({ value: { phoneVerifiedAt: verifiedAt } });
  });
  it("otro celular queda sin verificar", () => {
    expect(updateProfile(accountId, current, { phone: "0987654321" })).toMatchObject({
      value: { phone: "+593987654321", phoneVerifiedAt: null },
    });
  });
  it("sin perfil previo exige nombre y celular", () => {
    expect(updateProfile(accountId, null, { fullName: "Ana" })).toMatchObject({ error: { code: "PROFILE_INCOMPLETE" } });
    expect(updateProfile(accountId, null, { fullName: "Ana", phone: "0991234567" })).toMatchObject({
      value: { fullName: "Ana", phone: "+593991234567", phoneVerifiedAt: null },
    });
  });
  it("valida el celular nuevo", () => {
    expect(updateProfile(accountId, current, { phone: "+59372345678" })).toMatchObject({ error: { code: "INVALID_PHONE" } });
  });
});
