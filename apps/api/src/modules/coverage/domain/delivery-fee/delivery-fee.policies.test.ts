import { describe, expect, it } from "vitest";
import { DistanceBandsPolicy } from "./distance-bands.policy.js";
import { FlatFeePolicy } from "./flat-fee.policy.js";

describe("FlatFeePolicy", () => {
  it("cobra lo mismo a cualquier distancia", () => {
    const policy = new FlatFeePolicy(150);
    expect(policy.quote()).toEqual({ ok: true, value: 150 });
  });
  it.each([-1, 1.5])("rechaza feeCents %d", (fee) => {
    expect(() => new FlatFeePolicy(fee)).toThrow();
  });
});

describe("DistanceBandsPolicy", () => {
  const policy = new DistanceBandsPolicy([
    { upToMeters: 1000, feeCents: 100 },
    { upToMeters: 2500, feeCents: 150 },
  ]);

  it.each([
    [0, 100],
    [1000, 100], // el límite es inclusivo
    [1001, 150],
    [2500, 150],
  ])("a %d m cobra %d centavos", (meters, fee) => {
    expect(policy.quote(meters)).toEqual({ ok: true, value: fee });
  });

  it("más allá del último tramo devuelve TOO_FAR", () => {
    const result = policy.quote(2501);
    expect(!result.ok && result.error.code).toBe("TOO_FAR");
  });

  it("redondea hacia arriba al múltiplo pedido", () => {
    const rounded = new DistanceBandsPolicy([{ upToMeters: 1000, feeCents: 110 }], 25);
    expect(rounded.quote(10)).toEqual({ ok: true, value: 125 });
  });

  it.each([
    [[]],
    [[{ upToMeters: 0, feeCents: 100 }]],
    [[{ upToMeters: 2000, feeCents: 100 }, { upToMeters: 1000, feeCents: 150 }]],
    [[{ upToMeters: 1000, feeCents: -5 }]],
  ])("rechaza tramos inválidos %j", (bands) => {
    expect(() => new DistanceBandsPolicy(bands)).toThrow();
  });
});
