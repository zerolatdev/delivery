import { afterEach, describe, expect, it, vi } from "vitest";
import { createLocationProvider, type LocationApi } from "./create-location-provider";

const position = (timestamp: number) => ({ coords: { latitude: -4.8686, longitude: -79.1325, accuracy: 12 }, timestamp });

function api(overrides: Partial<LocationApi> = {}): LocationApi {
  return {
    getForegroundPermissionsAsync: async () => ({ status: "granted" }),
    requestForegroundPermissionsAsync: async () => ({ status: "granted" }),
    getLastKnownPositionAsync: async () => null,
    getCurrentPositionAsync: async () => position(2),
    ...overrides,
  };
}

afterEach(() => vi.useRealTimers());

describe("createLocationProvider", () => {
  it.each([
    ["granted", "granted"],
    ["denied", "denied"],
    ["undetermined", "undetermined"],
    ["algo-nuevo", "undetermined"],
  ])("traduce el permiso %s a %s", async (status, expected) => {
    const provider = createLocationProvider(api({ getForegroundPermissionsAsync: async () => ({ status }) }));
    expect(await provider.foregroundPermission()).toBe(expected);
  });

  it("sin permiso no lee la ubicación", async () => {
    const getCurrentPositionAsync = vi.fn(async () => position(2));
    const provider = createLocationProvider(api({ getForegroundPermissionsAsync: async () => ({ status: "denied" }), getCurrentPositionAsync }));
    expect(await provider.currentFix()).toBeNull();
    expect(getCurrentPositionAsync).not.toHaveBeenCalled();
  });

  it("usa la última posición conocida si es reciente", async () => {
    const provider = createLocationProvider(api({ getLastKnownPositionAsync: async () => position(1) }));
    expect(await provider.currentFix()).toEqual({ latitude: -4.8686, longitude: -79.1325, accuracyM: 12, recordedAt: 1 });
  });

  it("si no hay posición reciente, pide una nueva", async () => {
    const provider = createLocationProvider(api());
    expect((await provider.currentFix())?.recordedAt).toBe(2);
  });

  it("devuelve null si la lectura falla", async () => {
    const provider = createLocationProvider(api({ getCurrentPositionAsync: async () => Promise.reject(new Error("GPS apagado")) }));
    expect(await provider.currentFix()).toBeNull();
  });

  it("devuelve null si la lectura tarda más que el timeout", async () => {
    vi.useFakeTimers();
    const provider = createLocationProvider(api({ getCurrentPositionAsync: () => new Promise(() => {}) }));
    const fix = provider.currentFix({ timeoutMs: 5_000 });
    await vi.advanceTimersByTimeAsync(5_000);
    expect(await fix).toBeNull();
  });

  it("precisa: ignora la última conocida (puede venir de la antena) y pide una lectura fina", async () => {
    const getCurrentPositionAsync = vi.fn(async () => position(2));
    const provider = createLocationProvider(api({ getLastKnownPositionAsync: async () => position(1), getCurrentPositionAsync }));
    expect((await provider.currentFix({ precise: true }))?.recordedAt).toBe(2);
    expect(getCurrentPositionAsync).toHaveBeenCalledWith({ precise: true });
  });
});
