import { describe, expect, it } from "vitest";
import { currentLegalDocumentsResponseSchema } from "./legal";

const doc = {
  id: "0195f0a0-0000-7000-8000-000000000001",
  kind: "terms",
  version: "0-borrador",
  isDraft: true,
  content: "Texto",
  contentHash: "a".repeat(64),
  publishedAt: "2026-12-03T00:00:00.000Z",
};

describe("currentLegalDocumentsResponseSchema", () => {
  it("acepta documentos válidos", () => {
    expect(currentLegalDocumentsResponseSchema.parse({ documents: [doc] })).toEqual({ documents: [doc] });
  });
  it("rechaza un tipo de documento desconocido", () => {
    expect(currentLegalDocumentsResponseSchema.safeParse({ documents: [{ ...doc, kind: "cookies" }] }).success).toBe(false);
  });
  it("rechaza un hash que no es sha256 hexadecimal", () => {
    expect(currentLegalDocumentsResponseSchema.safeParse({ documents: [{ ...doc, contentHash: "abc" }] }).success).toBe(false);
  });
});
