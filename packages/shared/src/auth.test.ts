import { describe, expect, it } from "vitest";
import { registerCustomerRequestSchema } from "./auth";

const valid = {
  email: "ana@example.com",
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
  it("descarta una contraseña si la app vieja la envía", () => {
    expect(registerCustomerRequestSchema.parse({ ...valid, password: "x" })).not.toHaveProperty("password");
  });
  it.each([
    ["sin aceptar documentos", { acceptedDocumentIds: [] }],
    ["nombre de un carácter", { fullName: "A" }],
    ["marketing ausente", { marketingOptIn: undefined }],
    ["origen desconocido", { source: "desktop" }],
  ])("rechaza %s", (_label, override) => {
    expect(registerCustomerRequestSchema.safeParse({ ...valid, ...override }).success).toBe(false);
  });
});
