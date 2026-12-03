import { describe, expect, it } from "vitest";
import { parseAccountId } from "./ids.js";

describe("parseAccountId", () => {
  it("acepta un UUID y lo normaliza a minúsculas", () => {
    expect(parseAccountId("C24554FE-1403-46FA-B32D-D337BEC7803D")).toBe("c24554fe-1403-46fa-b32d-d337bec7803d");
  });

  it.each(["", "123", "c24554fe-1403-46fa-b32d-d337bec7803d-extra", "not-a-uuid-at-all-xxxxxxxxxxxxxxxxxxxx"])(
    "rechaza %j",
    (raw) => expect(parseAccountId(raw)).toBeNull(),
  );
});
