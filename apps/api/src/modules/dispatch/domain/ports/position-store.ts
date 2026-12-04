import type { GeoPoint } from "../../../../shared-kernel/index.js";
import type { PositionFix } from "../tracking/position-fix.js";

export interface LatestPosition {
  readonly point: GeoPoint;
  readonly recordedAt: Date;
  readonly receivedAt: Date;
}

/** Historial de ubicaciones del repartidor, siempre ligado a una entrega (D13). */
export interface PositionStore {
  /** Idempotente por (repartidor, hora del teléfono): reenviar un lote no duplica. */
  record(courierId: string, deliveryId: string, fixes: readonly PositionFix[], receivedAt: Date): Promise<void>;
  /** Última lectura de la entrega según la hora del teléfono (los lotes llegan desordenados). */
  latestFor(deliveryId: string): Promise<LatestPosition | null>;
  /** Borra hasta `limit` lecturas anteriores a `cutoff`; devuelve cuántas borró. */
  purgeOlderThan(cutoff: Date, limit: number): Promise<number>;
}

export const POSITION_STORE = Symbol("POSITION_STORE");
