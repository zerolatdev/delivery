import type { GeoFix, LocationPermission, LocationProvider } from "./location-provider";

/** Lo mínimo de expo-location que se usa; así el núcleo se prueba sin React Native. */
export interface LocationApi {
  getForegroundPermissionsAsync(): Promise<{ status: string }>;
  requestForegroundPermissionsAsync(): Promise<{ status: string }>;
  getLastKnownPositionAsync(opts: { maxAge: number }): Promise<RawPosition | null>;
  getCurrentPositionAsync(opts: { precise: boolean }): Promise<RawPosition>;
}

interface RawPosition {
  coords: { latitude: number; longitude: number; accuracy: number | null };
  timestamp: number;
}

const DEFAULT_MAX_AGE_MS = 60_000;
const DEFAULT_TIMEOUT_MS = 10_000;

const toPermission = (status: string): LocationPermission =>
  status === "granted" || status === "denied" ? status : "undetermined";

const toFix = (p: RawPosition): GeoFix => ({
  latitude: p.coords.latitude,
  longitude: p.coords.longitude,
  accuracyM: p.coords.accuracy ?? null,
  recordedAt: p.timestamp,
});

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), ms);
    promise.then(
      (value) => (clearTimeout(timer), resolve(value)),
      () => (clearTimeout(timer), resolve(null)),
    );
  });
}

export function createLocationProvider(api: LocationApi): LocationProvider {
  const foregroundPermission = async () => toPermission((await api.getForegroundPermissionsAsync()).status);
  return {
    foregroundPermission,
    requestForeground: async () => toPermission((await api.requestForegroundPermissionsAsync()).status),
    async currentFix(opts = {}) {
      if ((await foregroundPermission()) !== "granted") return null;
      const { precise = false, maxAgeMs: maxAge = DEFAULT_MAX_AGE_MS } = opts;
      // La última posición conocida es inmediata; solo si es vieja se espera una lectura nueva.
      const last = precise ? null : await api.getLastKnownPositionAsync({ maxAge }).catch(() => null);
      if (last) return toFix(last);
      const fresh = await withTimeout(api.getCurrentPositionAsync({ precise }), opts.timeoutMs ?? DEFAULT_TIMEOUT_MS);
      return fresh ? toFix(fresh) : null;
    },
  };
}
