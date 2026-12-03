import { describe, expect, it } from "vitest";
import { parseEmail } from "./email.js";

describe("parseEmail", () => {
  it("normaliza espacios y mayúsculas", () => {
    expect(parseEmail("  Ana.Perez@Example.COM ")).toEqual({ ok: true, value: "ana.perez@example.com" });
  });

  it.each(["", "ana", "ana@", "@example.com", "ana@example", "ana perez@example.com", `${"a".repeat(250)}@x.com`])(
    "rechaza %j",
    (raw) => expect(parseEmail(raw)).toMatchObject({ ok: false, error: { code: "INVALID_EMAIL", kind: "invalid" } }),
  );
});
