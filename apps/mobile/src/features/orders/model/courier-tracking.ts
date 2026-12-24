import type { OrderTrackingResponse } from "@delivery/shared";
import type { MessageKey } from "@/shared/lib/i18n/es";
import { clockTime } from "./order-progress";

const MINUTE = 60_000;
const ROUND = 5 * MINUTE;

/** Rango de llegada: la estimación es en línea recta, así que se muestra con holgura. */
export function etaWindow(etaSeconds: number, nowMs: number): { from: string; to: string } {
  const eta = etaSeconds * 1000;
  const roundUp = (ms: number) => clockTime(new Date(Math.ceil(ms / ROUND) * ROUND).toISOString());
  return { from: roundUp(nowMs + eta), to: roundUp(nowMs + eta * 1.5 + 5 * MINUTE) };
}

export interface CourierView {
  /** Qué decir cuando no hay mapa. */
  message: MessageKey | null;
  map: {
    courier: { lat: number; lng: number };
    eta: { from: string; to: string } | null;
    /** Antigüedad de la posición si el repartidor pasa por una zona sin señal. */
    staleMinutes: number | null;
  } | null;
}

/** Qué ve el cliente del repartidor; null si la entrega ya se cerró. */
export function courierView({ status, position, stale, etaSeconds }: OrderTrackingResponse, nowMs: number): CourierView | null {
  if (status === "OPEN") return { message: "orders.tracking.searching", map: null };
  if (status === "ASSIGNED") return { message: "orders.tracking.assigned", map: null };
  if (status !== "PICKED_UP") return null;
  if (!position) return { message: "orders.tracking.noPosition", map: null };
  return {
    message: null,
    map: {
      courier: position.location,
      eta: stale || etaSeconds === null ? null : etaWindow(etaSeconds, nowMs),
      staleMinutes: stale ? Math.max(1, Math.round((nowMs - new Date(position.recordedAt).getTime()) / MINUTE)) : null,
    },
  };
}
