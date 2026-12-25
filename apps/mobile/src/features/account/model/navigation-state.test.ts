import type { MeResponse } from "@delivery/shared";
import { describe, expect, it } from "vitest";
import { areaOf, navigationStateOf } from "./navigation-state";

const me = (roles: MeResponse["roles"], pendingAcceptances: MeResponse["consents"]["pendingAcceptances"] = []): MeResponse => ({
  account: { id: "0195f0a0-0000-7000-8000-000000000001", email: "ana@example.com", status: "active" },
  roles,
  consents: { marketing: false, pendingAcceptances },
});
const newTerms = [{ id: "0195f0a0-0000-7000-8000-0000000000aa", kind: "terms" as const }];

describe("navigationStateOf", () => {
  it.each([
    ["sesión cargando", "loading", { status: "pending" }, { kind: "loading" }],
    ["sin sesión", "signed_out", { status: "pending" }, { kind: "signed_out" }],
    ["entró por el enlace del correo", "password_required", { status: "pending" }, { kind: "set_password" }],
    ["cargando /me", "signed_in", { status: "pending" }, { kind: "loading" }],
    ["/me falló", "signed_in", { status: "error" }, { kind: "unavailable" }],
    ["/me falló al refrescar: sigue con lo que ya sabía", "signed_in", { status: "error", data: me([{ role: "courier", status: "approved" }]) }, { kind: "area", area: "courier" }],
    ["cliente", "signed_in", { status: "success", data: me([{ role: "customer", status: "approved" }]) }, { kind: "area", area: "customer" }],
    ["repartidor en revisión", "signed_in", { status: "success", data: me([{ role: "courier", status: "pending" }]) }, { kind: "pending" }],
    ["términos nuevos sin aceptar", "signed_in", { status: "success", data: me([{ role: "customer", status: "approved" }], newTerms) }, { kind: "accept_terms" }],
    ["términos nuevos, aún sin rol", "signed_in", { status: "success", data: me([{ role: "courier", status: "pending" }], newTerms) }, { kind: "accept_terms" }],
  ] as const)("%s", (_label, session, query, expected) => {
    expect(navigationStateOf(session, query)).toEqual(expected);
  });
});

describe("areaOf", () => {
  it("solo roles aprobados", () => {
    expect(areaOf([{ role: "admin", status: "pending" }])).toBeNull();
    expect(areaOf([{ role: "merchant", status: "rejected" }, { role: "courier", status: "approved" }])).toBe("courier");
  });
  it("con varios roles aprobados, admin primero y luego cliente", () => {
    expect(areaOf([{ role: "customer", status: "approved" }, { role: "admin", status: "approved" }])).toBe("admin");
    expect(areaOf([{ role: "courier", status: "approved" }, { role: "customer", status: "approved" }])).toBe("customer");
  });
});
