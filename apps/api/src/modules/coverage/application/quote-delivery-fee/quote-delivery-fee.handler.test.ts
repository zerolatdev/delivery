import { describe, expect, it } from "vitest";
import { InMemoryServiceAreaRepository } from "../../../../../test/fakes/in-memory-service-area.repository.js";
import { DistanceBandsPolicy } from "../../domain/delivery-fee/distance-bands.policy.js";
import { FlatFeePolicy } from "../../domain/delivery-fee/flat-fee.policy.js";
import { type Boundary, ServiceArea, type ServiceAreaId } from "../../domain/service-area.js";
import { point } from "../../domain/test-points.js";
import { CheckCoverage } from "../check-coverage/check-coverage.handler.js";
import { QuoteDeliveryFee } from "./quote-delivery-fee.handler.js";

const square = (lat: number, lng: number, size: number): Boundary => [
  point(lat, lng),
  point(lat, lng + size),
  point(lat + size, lng + size),
  point(lat + size, lng),
  point(lat, lng),
];

function setup() {
  const repository = new InMemoryServiceAreaRepository();
  const town = new ServiceArea("0195f0a0-0000-7000-8000-000000000001" as ServiceAreaId, "Pueblo", new FlatFeePolicy(150), 1);
  const outskirts = new ServiceArea(
    "0195f0a0-0000-7000-8000-000000000002" as ServiceAreaId,
    "Periferia",
    new DistanceBandsPolicy([{ upToMeters: 500, feeCents: 200 }]),
    1,
  );
  repository.add(town, square(0, 0, 0.02));
  repository.add(outskirts, square(0.02, 0, 0.02));
  return { quote: new QuoteDeliveryFee(repository), check: new CheckCoverage(repository), town };
}

describe("QuoteDeliveryFee", () => {
  it("cotiza con el área del destino", async () => {
    const { quote, town } = setup();
    const result = await quote.execute(point(0.001, 0.001), point(0.01, 0.001));
    expect(result.ok && result.value).toMatchObject({ serviceAreaId: town.id, feeCents: 150, policyKind: "flat" });
  });

  it.each([
    ["destino", point(0.001, 0.001), point(0.5, 0.5)],
    ["origen", point(0.5, 0.5), point(0.001, 0.001)],
  ])("rechaza con OUTSIDE_SERVICE_AREA si el %s está fuera", async (_, pickup, dropoff) => {
    const result = await setup().quote.execute(pickup, dropoff);
    expect(!result.ok && result.error.code).toBe("OUTSIDE_SERVICE_AREA");
  });

  it("cotiza varios orígenes en orden; uno fuera de zona no afecta a los demás", async () => {
    const pickups = [point(0.001, 0.001), point(0.5, 0.5), point(0.002, 0.001)];
    const results = await setup().quote.executeMany(pickups, point(0.01, 0.001));
    expect(results.map((r) => (r.ok ? r.value.feeCents : r.error.code))).toEqual([150, "OUTSIDE_SERVICE_AREA", 150]);
  });

  it("propaga TOO_FAR de la tarifa del área de destino", async () => {
    const result = await setup().quote.execute(point(0.001, 0.001), point(0.03, 0.001));
    expect(!result.ok && result.error.code).toBe("TOO_FAR");
  });
});

describe("CheckCoverage", () => {
  it("responde si el punto está en zona", async () => {
    const { check } = setup();
    expect(await check.execute(point(0.01, 0.01))).toBe(true);
    expect(await check.execute(point(1, 1))).toBe(false);
  });
});
