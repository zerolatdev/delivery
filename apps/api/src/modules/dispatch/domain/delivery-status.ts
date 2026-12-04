import type { DeliveryStatus } from "@delivery/shared";

export type { DeliveryStatus };

/**
 * Fuente única de la máquina de estados de la entrega (regla 12). Lo que no está aquí se rechaza.
 * Después del retiro no hay cancelación: la comida ya salió (se resuelve con FAILED y el operador).
 */
export const DELIVERY_TRANSITIONS: Readonly<Record<DeliveryStatus, readonly DeliveryStatus[]>> = {
  OPEN: ["ASSIGNED", "CANCELLED"],
  ASSIGNED: ["PICKED_UP", "OPEN", "CANCELLED"],
  PICKED_UP: ["DELIVERED", "FAILED"],
  DELIVERED: [],
  FAILED: [],
  CANCELLED: [],
};

export const canTransition = (from: DeliveryStatus, to: DeliveryStatus): boolean => DELIVERY_TRANSITIONS[from].includes(to);

export const isTerminal = (status: DeliveryStatus): boolean => DELIVERY_TRANSITIONS[status].length === 0;

/** Entregas que ocupan al repartidor (capacidad 1 en el MVP). */
export const ACTIVE_STATUSES: readonly DeliveryStatus[] = ["ASSIGNED", "PICKED_UP"];
