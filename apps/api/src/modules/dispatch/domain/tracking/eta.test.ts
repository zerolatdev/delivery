import { describe, expect, it } from "vitest";
import { GeoPoint } from "../../../../shared-kernel/index.js";
import { isStale, naiveEtaSeconds } from "./eta.js";

const point = (lat: number, lng: number) => {
  const p = GeoPoint.create(lat, lng);
  if (!p.ok) throw new Error();
  return p.value;
};

describe("naiveEtaSeconds", () => {
  it("≈1 km en línea recta → 1,35 km a 5 m/s ≈ 270 s; mismo punto → 0", () => {
    const a = point(-4.8686, -79.1325);
    const b = point(-4.8776, -79.1325); // ~1 km al sur
    expect(naiveEtaSeconds(a, b)).toBeGreaterThan(260);
    expect(naiveEtaSeconds(a, b)).toBeLessThan(280);
    expect(naiveEtaSeconds(a, a)).toBe(0);
  });
});

describe("isStale", () => {
  it("más de 60 s sin lecturas", () => {
    const now = new Date("2026-12-04T15:00:00Z");
    expect(isStale(new Date(now.getTime() - 60_000), now)).toBe(false);
    expect(isStale(new Date(now.getTime() - 60_001), now)).toBe(true);
  });
});
