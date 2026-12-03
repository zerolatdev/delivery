import { describe, expect, it } from "vitest";
import { ApiError, type ApiErrorKind } from "./errors";

describe("ApiError.transient", () => {
  it.each<[ApiErrorKind, number | null, boolean]>([
    ["network", null, true],
    ["timeout", null, true],
    ["http", 408, true],
    ["http", 429, true],
    ["http", 500, true],
    ["http", 503, true],
    ["http", 400, false],
    ["http", 401, false],
    ["http", 404, false],
    ["http", 422, false],
    ["contract", 200, false],
  ])("%s %s → %s", (kind, status, transient) => {
    expect(new ApiError(kind, status, "x").transient).toBe(transient);
  });
});
