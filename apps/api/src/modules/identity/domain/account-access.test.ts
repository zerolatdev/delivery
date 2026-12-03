import { describe, expect, it } from "vitest";
import { type AccountAccess, accessRoles } from "./account-access.js";

const access = (status: AccountAccess["status"], roles: AccountAccess["roles"] = []): AccountAccess => ({
  status,
  roles,
});

describe("accessRoles", () => {
  it("una cuenta eliminada no tiene acceso", () => {
    expect(accessRoles(access("deleted", [{ role: "customer", status: "approved" }]))).toBeNull();
  });

  it("solo cuentan los roles aprobados", () => {
    const roles = accessRoles(
      access("active", [
        { role: "customer", status: "approved" },
        { role: "courier", status: "pending" },
        { role: "merchant", status: "revoked" },
        { role: "admin", status: "suspended" },
      ]),
    );
    expect(roles && [...roles]).toEqual(["customer"]);
  });

  it("una cuenta pendiente entra, aunque sin roles aprobados", () => {
    expect(accessRoles(access("pending", [{ role: "customer", status: "pending" }]))?.size).toBe(0);
  });
});
