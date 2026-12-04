import type { PositionFix } from "../tracking/position-fix.js";

/** Historial de ubicaciones del repartidor, siempre ligado a una entrega (D13). */
export interface PositionStore {
  /** Idempotente por (repartidor, hora del teléfono): reenviar un lote no duplica. */
  record(courierId: string, deliveryId: string, fixes: readonly PositionFix[], receivedAt: Date): Promise<void>;
}

export const POSITION_STORE = Symbol("POSITION_STORE");
