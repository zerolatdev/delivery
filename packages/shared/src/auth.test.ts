import { describe, expect, it } from "vitest";
import { registerCustomerRequestSchema } from "./auth";

const valid = {
  email: "ana@example.com",
  password: "Clave-Segura-2026",
  fullName: "  Ana Pérez ",
  phone: "0991234567",
  acceptedDocumentIds: ["019ae4a0-0000-7000-8000-000000000001"],
  marketingOptIn: false,
  source: "mobile",
};

describe("registerCustomerRequestSchema", () => {
  it("acepta un registro válido y recorta el nombre", () => {
    expect(registerCustomerRequestSchema.parse(valid).fullName).toBe("Ana Pérez");
  });
  it.each([
    ["sin aceptar documentos", { acceptedDocumentIds: [] }],
    ["contraseña corta", { password: "1234567" }],
    ["marketing ausente", { marketingOptIn: undefined }],
    ["origen desconocido", { source: "desktop" }],
  ])("rechaza %s", (_label, override) => {
    expect(registerCustomerRequestSchema.safeParse({ ...valid, ...override }).success).toBe(false);
  });
});
