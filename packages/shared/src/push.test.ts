import { describe, expect, it } from "vitest";
import { registerPushDeviceRequestSchema } from "./push";

describe("registerPushDeviceRequestSchema", () => {
  it("acepta tokens de Expo", () => {
    for (const token of ["ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]", "ExpoPushToken[abc-123]"]) {
      expect(registerPushDeviceRequestSchema.safeParse({ token, platform: "android" }).success).toBe(true);
    }
  });

  it("rechaza tokens que no son de Expo y plataformas desconocidas", () => {
    expect(registerPushDeviceRequestSchema.safeParse({ token: "fcm-token-abc", platform: "android" }).success).toBe(false);
    expect(registerPushDeviceRequestSchema.safeParse({ token: "ExponentPushToken[]", platform: "ios" }).success).toBe(false);
    expect(registerPushDeviceRequestSchema.safeParse({ token: "ExpoPushToken[a]", platform: "web" }).success).toBe(false);
  });
});
