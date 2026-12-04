import { describe, expect, it } from "vitest";
import { GeoPoint } from "../../../../shared-kernel/index.js";
import { type PositionFix, screenFixes } from "./position-fix.js";

const now = new Date("2026-12-04T15:00:00Z");
const point = (() => {
  const p = GeoPoint.create(-4.8686, -79.1325);
  if (!p.ok) throw new Error();
  return p.value;
})();
const fix = (accuracyM: number, offsetMs = 0): PositionFix => ({
  point,
  accuracyM,
  recordedAt: new Date(now.getTime() + offsetMs),
  speedMps: null,
  headingDeg: null,
});

describe("screenFixes", () => {
  it("descarta precisión peor que 100 m y relojes adelantados más de 5 min; el resto pasa", () => {
    const result = screenFixes([fix(10), fix(100), fix(101), fix(10, 5 * 60_000), fix(10, 5 * 60_000 + 1), fix(10, -3_600_000)], now);
    expect(result.kept.map((f) => [f.accuracyM, f.recordedAt.getTime() - now.getTime()])).toEqual([
      [10, 0],
      [100, 0],
      [10, 5 * 60_000],
      [10, -3_600_000],
    ]);
    expect({ inaccurate: result.inaccurate, clockAhead: result.clockAhead }).toEqual({ inaccurate: 1, clockAhead: 1 });
  });
});
