export type LocationPermission = "granted" | "denied" | "undetermined";

export interface GeoFix {
  latitude: number;
  longitude: number;
  /** Radio de incertidumbre en metros; null si el sistema no lo informa. */
  accuracyM: number | null;
  /** Epoch ms de la lectura (no de la consulta). */
  recordedAt: number;
}

/**
 * Ubicación en primer plano (cliente y comercio). La pide solo la pantalla que la necesita y
 * nunca bloquea el flujo: sin permiso o sin señal, la persona mueve el pin a mano.
 */
export interface LocationProvider {
  foregroundPermission(): Promise<LocationPermission>;
  requestForeground(): Promise<LocationPermission>;
  /** Lectura reciente o actual; null si no hay permiso, falla o tarda más de `timeoutMs`. */
  currentFix(opts?: { maxAgeMs?: number; timeoutMs?: number }): Promise<GeoFix | null>;
}
