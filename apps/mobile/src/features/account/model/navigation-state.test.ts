import type { MeResponse } from "@delivery/shared";
import { describe, expect, it } from "vitest";
import { areaOf, navigationStateOf } from "./navigation-state";

const me = (roles: MeResponse["roles"]): MeResponse => ({
  account: { id: "0195f0a0-0000-7000-8000-000000000001", email: "ana@example.com", status: "active" },
  roles,
  consents: { marketing: false, pendingAcceptances: [] },
});

describe("navigationStateOf", () => {
  it.each([
    ["sesión cargando", "loading", { status: "pending" }, { kind: "loading" }],
    ["sin sesión", "signed_out", { status: "pending" }, { kind: "signed_out" }],
    ["entró por el enlace del correo", "password_required", { status: "pending" }, { kind: "set_password" }],
    ["cargando /me", "signed_in", { status: "pending" }, { kind: "loading" }],
    ["/me falló", "signed_in", { status: "error" }, { kind: "unavailable" }],
    ["cliente", "signed_in", { status: "success", data: me([{ role: "customer", status: "approved" }]) }, { kind: "area", area: "customer" }],
    ["repartidor en revisión", "signed_in", { status: "success", data: me([{ role: "courier", status: "pending" }]) }, { kind: "pending" }],
  ] as const)("%s", (_label, session, query, expected) => {
    expect(navigationStateOf(session, query)).toEqual(expected);
  });
});

describe("areaOf", () => {
  it("solo roles aprobados; admin no es un área de la app", () => {
    expect(areaOf([{ role: "admin", status: "approved" }])).toBeNull();
    expect(areaOf([{ role: "merchant", status: "rejected" }, { role: "courier", status: "approved" }])).toBe("courier");
  });
  it("con varios roles aprobados, cliente primero", () => {
    expect(areaOf([{ role: "courier", status: "approved" }, { role: "customer", status: "approved" }])).toBe("customer");
  });
});
