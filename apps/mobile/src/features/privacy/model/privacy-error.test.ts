import { describe, expect, it } from "vitest";
import { ApiError } from "@/shared/api-client/errors";
import { exportFileTitle, privacyErrorMessage } from "./privacy-error";

describe("privacyErrorMessage", () => {
  it("distingue la falta de señal y el timeout", () => {
    expect(privacyErrorMessage(new ApiError("network", null, "x"))).toBe("privacy.error.network");
    expect(privacyErrorMessage(new ApiError("timeout", null, "x"))).toBe("privacy.error.network");
  });

  it("cualquier otro error es inesperado", () => {
    expect(privacyErrorMessage(new ApiError("http", 500, "x", { code: "INTERNAL_ERROR" }))).toBe("privacy.error.unexpected");
    expect(privacyErrorMessage(new Error("x"))).toBe("privacy.error.unexpected");
  });
});

describe("exportFileTitle", () => {
  it("usa solo la fecha de la exportación", () => {
    expect(exportFileTitle("2026-12-03T17:45:00.000Z")).toBe("mis-datos-2026-12-03.json");
  });
});
