import { describe, expect, it } from "vitest";
import { domainError, err, ok, type ErrorKind } from "../../shared-kernel/index.js";
import { DomainHttpError, unwrapOrThrow } from "./result-http.js";

describe("mapeo ErrorKind → status HTTP", () => {
  const cases: [ErrorKind, number][] = [
    ["invalid", 400],
    ["not_found", 404],
    ["conflict", 409],
    ["rule_violation", 422],
    ["forbidden", 403],
    ["unavailable", 503],
  ];

  it.each(cases)("%s → %i", (kind, status) => {
    expect(new DomainHttpError(domainError(kind, "SOME_CODE", "x")).status).toBe(status);
  });
});

describe("unwrapOrThrow", () => {
  it("devuelve el valor de un ok", () => {
    expect(unwrapOrThrow(ok(42))).toBe(42);
  });

  it("lanza DomainHttpError con el error de un err", () => {
    const error = domainError("conflict", "ALREADY_EXISTS", "ya existe");
    expect(() => unwrapOrThrow(err(error))).toThrow(DomainHttpError);
    try {
      unwrapOrThrow(err(error));
    } catch (e) {
      expect((e as DomainHttpError).error).toBe(error);
    }
  });
});
