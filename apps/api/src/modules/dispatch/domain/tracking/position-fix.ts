import type { GeoPoint } from "../../../../shared-kernel/index.js";

/** Lectura del GPS ya validada en forma. `recordedAt` es la hora del teléfono. */
export interface PositionFix {
  readonly point: GeoPoint;
  readonly accuracyM: number;
  readonly recordedAt: Date;
  readonly speedMps: number | null;
  readonly headingDeg: number | null;
}

/** Con peor precisión el punto no sirve para el mapa (teléfonos baratos entre cerros). */
export const MAX_ACCURACY_M = 100;
/** Relojes de teléfono desfasados: más adelantado que esto respecto del servidor, se descarta. */
export const MAX_CLOCK_AHEAD_MS = 5 * 60_000;

export interface ScreenedFixes {
  readonly kept: PositionFix[];
  readonly inaccurate: number;
  readonly clockAhead: number;
}

/** Puertas de calidad (T3): se descartan, no se corrigen. */
export function screenFixes(fixes: readonly PositionFix[], receivedAt: Date): ScreenedFixes {
  let inaccurate = 0;
  let clockAhead = 0;
  const kept: PositionFix[] = [];
  for (const fix of fixes) {
    if (fix.accuracyM > MAX_ACCURACY_M) inaccurate++;
    else if (fix.recordedAt.getTime() - receivedAt.getTime() > MAX_CLOCK_AHEAD_MS) clockAhead++;
    else kept.push(fix);
  }
  return { kept, inaccurate, clockAhead };
}
