import { describe, expect, it } from "vitest";
import { ApiError } from "./errors";
import { backoffMs, MAX_QUERY_RETRIES, shouldRetryQuery } from "./retry";

describe("backoffMs (exponencial con full jitter)", () => {
  it("con random=1 crece 1s, 2s, 4s… hasta el tope de 30s", () => {
    const top = () => 0.999_999;
    expect([0, 1, 2, 3, 4, 5, 6].map((n) => backoffMs(n, top))).toEqual([999, 1999, 3999, 7999, 15999, 29999, 29999]);
  });

  it("con random=0 no espera", () => {
    expect(backoffMs(3, () => 0)).toBe(0);
  });

  it("siempre queda entre 0 y el tope del intento", () => {
    for (let i = 0; i < 200; i++) {
      const ms = backoffMs(2);
      expect(ms).toBeGreaterThanOrEqual(0);
      expect(ms).toBeLessThan(4_000);
    }
  });
});

describe("shouldRetryQuery", () => {
  const network = new ApiError("network", null, "x");

  it("reintenta errores transitorios hasta el máximo", () => {
    expect(shouldRetryQuery(0, network)).toBe(true);
    expect(shouldRetryQuery(MAX_QUERY_RETRIES - 1, network)).toBe(true);
    expect(shouldRetryQuery(MAX_QUERY_RETRIES, network)).toBe(false);
  });

  it("no reintenta errores definitivos ni excepciones que no son del API", () => {
    expect(shouldRetryQuery(0, new ApiError("http", 404, "x"))).toBe(false);
    expect(shouldRetryQuery(0, new ApiError("contract", 200, "x"))).toBe(false);
    expect(shouldRetryQuery(0, new Error("bug"))).toBe(false);
  });
});
