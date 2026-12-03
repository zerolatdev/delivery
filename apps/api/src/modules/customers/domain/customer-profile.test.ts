import { describe, expect, it } from "vitest";
import { validateProfileData } from "./customer-profile.js";
import { parsePhoneEc } from "./phone-ec.js";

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
