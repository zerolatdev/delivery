import { describe, expect, it } from "vitest";
import { DistanceBandsPolicy } from "./delivery-fee/distance-bands.policy.js";
import { FlatFeePolicy } from "./delivery-fee/flat-fee.policy.js";
import { type ServiceAreaId, ServiceArea } from "./service-area.js";
import { point, ZUMBA_CENTER } from "./test-points.js";

const id = "0195f0a0-0000-7000-8000-000000000001" as ServiceAreaId;
const oneKmNorth = point(ZUMBA_CENTER.lat + 0.01, ZUMBA_CENTER.lng); // 1112 m en línea recta

describe("ServiceArea.quote", () => {
  it("cotiza con la distancia por calle y su política", () => {
    const area = new ServiceArea(id, "Zumba", new DistanceBandsPolicy([{ upToMeters: 1200, feeCents: 100 }, { upToMeters: 3000, feeCents: 150 }]));
    expect(area.quote(ZUMBA_CENTER, oneKmNorth)).toEqual({
      ok: true,
      value: { serviceAreaId: id, feeCents: 150, distanceMeters: 1501, policyKind: "distance_bands" },
    });
  });

  it("usa el factor de desvío del área", () => {
    const area = new ServiceArea(id, "Zumba", new FlatFeePolicy(100), 1);
    const result = area.quote(ZUMBA_CENTER, oneKmNorth);
    expect(result.ok && result.value.distanceMeters).toBe(1112);
  });

  it("propaga TOO_FAR de la política", () => {
    const area = new ServiceArea(id, "Zumba", new DistanceBandsPolicy([{ upToMeters: 500, feeCents: 100 }]));
    const result = area.quote(ZUMBA_CENTER, oneKmNorth);
    expect(!result.ok && result.error.code).toBe("TOO_FAR");
  });

  it("rechaza un factor de desvío menor que 1", () => {
    expect(() => new ServiceArea(id, "Zumba", new FlatFeePolicy(100), 0.9)).toThrow();
  });
});
