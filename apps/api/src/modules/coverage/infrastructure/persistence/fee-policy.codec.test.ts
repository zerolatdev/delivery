import { describe, expect, it } from "vitest";
import { DistanceBandsPolicy } from "../../domain/delivery-fee/distance-bands.policy.js";
import { FlatFeePolicy } from "../../domain/delivery-fee/flat-fee.policy.js";
import { decodeFeePolicy, encodeFeePolicy } from "./fee-policy.codec.js";

describe("codec de tarifas", () => {
  it.each([new FlatFeePolicy(150), new DistanceBandsPolicy([{ upToMeters: 1000, feeCents: 100 }], 25)])(
    "ida y vuelta de %o",
    (policy) => {
      expect(decodeFeePolicy(JSON.parse(JSON.stringify(encodeFeePolicy(policy))))).toEqual(policy);
    },
  );

  it("lanza con un kind desconocido", () => {
    expect(() => decodeFeePolicy({ kind: "nocturna", params: {} })).toThrow(/desconocida/);
  });

  it("lanza con parámetros inválidos", () => {
    expect(() => decodeFeePolicy({ kind: "flat", params: { feeCents: 1.5 } })).toThrow();
  });
});
