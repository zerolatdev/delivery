import { describe, expect, it } from "vitest";
import { countdown, readiness } from "./timing";

const due = "2026-12-04T17:05:00.000Z";
const at = (iso: string) => new Date(iso).getTime();

describe("tiempos de la bandeja", () => {
  it("cuenta regresiva en m:ss y null al vencer", () => {
    expect(countdown(due, at("2026-12-04T17:01:40.000Z"))).toBe("3:20");
    expect(countdown(due, at("2026-12-04T17:04:59.500Z"))).toBe("0:01");
    expect(countdown(due, at("2026-12-04T17:05:00.000Z"))).toBeNull();
  });

  it("listo en N min o atrasado N min", () => {
    expect(readiness(due, at("2026-12-04T16:59:30.000Z"))).toEqual({ late: false, minutes: 6 });
    expect(readiness(due, at("2026-12-04T17:09:00.000Z"))).toEqual({ late: true, minutes: 4 });
  });
});
