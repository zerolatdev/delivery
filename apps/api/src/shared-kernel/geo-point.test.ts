import { describe, expect, it } from "vitest";
import { GeoPoint } from "./geo-point.js";

describe("GeoPoint", () => {
  it("acepta un punto de Zumba", () => {
    const result = GeoPoint.create(-4.8686, -79.1325);
    expect(result.ok && { lat: result.value.lat, lng: result.value.lng }).toEqual({ lat: -4.8686, lng: -79.1325 });
  });

  it.each([
    [90, 180],
    [-90, -180],
  ])("acepta los límites (%d, %d)", (lat, lng) => {
    expect(GeoPoint.create(lat, lng).ok).toBe(true);
  });

  it.each([
    [90.0001, 0],
    [0, -180.0001],
    [Number.NaN, 0],
    [0, Number.POSITIVE_INFINITY],
  ])("rechaza (%d, %d) con INVALID_COORDINATES", (lat, lng) => {
    const result = GeoPoint.create(lat, lng);
    expect(!result.ok && result.error.code).toBe("INVALID_COORDINATES");
  });

  it("compara por valor", () => {
    const a = GeoPoint.create(1, 2);
    const b = GeoPoint.create(1, 2);
    const c = GeoPoint.create(2, 1);
    if (!a.ok || !b.ok || !c.ok) throw new Error("puntos inválidos");
    expect(a.value.equals(b.value)).toBe(true);
    expect(a.value.equals(c.value)).toBe(false);
  });
});
