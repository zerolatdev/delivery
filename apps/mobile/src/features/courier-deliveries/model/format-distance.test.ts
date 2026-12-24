import { expect, it } from "vitest";
import { formatDistance } from "./format-distance";

it("metros redondeados a 10 y kilómetros con una decimal", () => {
  expect(formatDistance(0)).toBe("10 m");
  expect(formatDistance(847)).toBe("850 m");
  expect(formatDistance(996)).toBe("1,0 km");
  expect(formatDistance(1240)).toBe("1,2 km");
});
