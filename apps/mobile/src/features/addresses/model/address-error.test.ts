import { describe, expect, it } from "vitest";
import { ApiError } from "@/shared/api-client/errors";
import { addressErrorMessage } from "./address-error";

const problem = (status: number, code: string) => new ApiError("http", status, "x", { code });

describe("addressErrorMessage", () => {
  it.each([
    ["OUTSIDE_SERVICE_AREA", 422, "addresses.error.outsideServiceArea"],
    ["ADDRESS_LIMIT_REACHED", 422, "addresses.error.limitReached"],
    ["VALIDATION_FAILED", 400, "addresses.error.invalid"],
    ["NOT_FOUND", 404, "addresses.error.notFound"],
  ])("traduce %s", (code, status, key) => {
    expect(addressErrorMessage(problem(status, code))).toBe(key);
  });

  it("distingue la falta de señal", () => {
    expect(addressErrorMessage(new ApiError("network", null, "x"))).toBe("addresses.error.network");
  });

  it("cualquier otro error es inesperado", () => {
    expect(addressErrorMessage(problem(500, "INTERNAL_ERROR"))).toBe("addresses.error.unexpected");
    expect(addressErrorMessage(new Error("x"))).toBe("addresses.error.unexpected");
  });
});
