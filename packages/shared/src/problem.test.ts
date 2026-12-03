import { describe, expect, it } from "vitest";
import { problemDetailsSchema } from "./problem";

const base = {
  type: "about:blank",
  title: "Not Found",
  status: 404,
  code: "NOT_FOUND",
  requestId: "3f1c2b9e-0d4a-4c1e-9a1b-2b3c4d5e6f70",
};

describe("problemDetailsSchema", () => {
  it("acepta una respuesta mínima", () => {
    expect(problemDetailsSchema.safeParse(base).success).toBe(true);
  });

  it("acepta códigos que la app aún no conoce (servidor más nuevo)", () => {
    expect(problemDetailsSchema.safeParse({ ...base, code: "SOME_FUTURE_CODE" }).success).toBe(true);
  });

  it("rechaza un code que no está en SCREAMING_SNAKE", () => {
    expect(problemDetailsSchema.safeParse({ ...base, code: "not found" }).success).toBe(false);
  });
});
