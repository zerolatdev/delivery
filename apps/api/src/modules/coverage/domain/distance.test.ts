import { describe, expect, it } from "vitest";
import { haversineMeters, roadEstimateMeters } from "./distance.js";
import { point, ZUMBA_CENTER } from "./test-points.js";

describe("distancia", () => {
  it("es cero para el mismo punto", () => {
    expect(haversineMeters(ZUMBA_CENTER, ZUMBA_CENTER)).toBe(0);
  });

  it("0,01° de latitud equivale a ~1112 m", () => {
    const north = point(ZUMBA_CENTER.lat + 0.01, ZUMBA_CENTER.lng);
    expect(haversineMeters(ZUMBA_CENTER, north)).toBeCloseTo(1111.95, 1);
  });

  it("0,01° de longitud cerca del ecuador mide casi lo mismo (cos 4,87° ≈ 0,996)", () => {
    const east = point(ZUMBA_CENTER.lat, ZUMBA_CENTER.lng + 0.01);
    expect(haversineMeters(ZUMBA_CENTER, east)).toBeCloseTo(1107.9, 0);
  });

  it("es simétrica", () => {
    const other = point(-4.875, -79.128);
    expect(haversineMeters(ZUMBA_CENTER, other)).toBe(haversineMeters(other, ZUMBA_CENTER));
  });

  it("la estimación por calle aplica el factor y redondea al metro", () => {
    const north = point(ZUMBA_CENTER.lat + 0.01, ZUMBA_CENTER.lng);
    expect(roadEstimateMeters(ZUMBA_CENTER, north, 1.35)).toBe(1501);
  });
});
