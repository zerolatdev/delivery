import { describe, expect, it } from "vitest";
import { registerPushDeviceRequestSchema } from "./push";

const installationId = "0193a6f4-6b1e-7c2d-9e3f-1a2b3c4d5e6f";

describe("registerPushDeviceRequestSchema", () => {
  it("acepta tokens de Expo", () => {
    for (const token of ["ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]", "ExpoPushToken[abc-123]"]) {
      expect(registerPushDeviceRequestSchema.safeParse({ token, platform: "android", installationId }).success).toBe(true);
    }
  });

  it("rechaza tokens que no son de Expo y plataformas desconocidas", () => {
    expect(registerPushDeviceRequestSchema.safeParse({ token: "fcm-token-abc", platform: "android", installationId }).success).toBe(false);
    expect(registerPushDeviceRequestSchema.safeParse({ token: "ExponentPushToken[]", platform: "ios", installationId }).success).toBe(false);
    expect(registerPushDeviceRequestSchema.safeParse({ token: "ExpoPushToken[a]", platform: "web", installationId }).success).toBe(false);
    expect(registerPushDeviceRequestSchema.safeParse({ token: "ExpoPushToken[a]", platform: "ios" }).success).toBe(false);
  });
});
