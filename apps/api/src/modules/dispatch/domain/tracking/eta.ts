import type { GeoPoint } from "../../../../shared-kernel/index.js";
import { straightLineMeters } from "../distance.js";

/** Las calles de Zumba serpentean entre cerros: la línea recta se queda corta. */
export const DETOUR_FACTOR = 1.35;
/** 18 km/h en moto por calles de pueblo, en metros por segundo. */
export const COURIER_SPEED_MPS = 5;
/** Sin lecturas en este tiempo, el mapa avisa que la posición puede estar desactualizada. */
export const STALE_AFTER_MS = 60_000;

/** ETA ingenua (sin motor de rutas): distancia × desvío / velocidad, en segundos. */
export function naiveEtaSeconds(from: GeoPoint, to: GeoPoint): number {
  return Math.round((straightLineMeters(from, to) * DETOUR_FACTOR) / COURIER_SPEED_MPS);
}

/** La frescura se mide con la hora del servidor: el reloj del teléfono puede estar desfasado. */
export function isStale(receivedAt: Date, now: Date): boolean {
  return now.getTime() - receivedAt.getTime() > STALE_AFTER_MS;
}
