import type { ActiveDelivery } from "@delivery/shared";

export interface Assignment {
  delivery: ActiveDelivery | null;
  /** El servidor le quitó la entrega (la canceló el comercio): hay que avisarle que no siga en camino. */
  lost: boolean;
  /** El repartidor la está cerrando (liberar, entregar…): que desaparezca es lo esperado. */
  closing?: boolean;
}

/**
 * Estado siguiente al consultar el servidor. Si la entrega desaparece sin que el
 * repartidor la estuviera cerrando, la cerró otro. `closing` cubre la acción que llegó al servidor
 * pero cuya respuesta se perdió.
 */
export function nextAssignment(previous: Assignment | undefined, delivery: ActiveDelivery | null): Assignment {
  if (delivery) {
    const stillClosing = previous?.closing && previous.delivery?.id === delivery.id;
    return { delivery, lost: false, ...(stillClosing && { closing: true }) };
  }
  if (previous?.closing) return { delivery: null, lost: false };
  return { delivery: null, lost: previous !== undefined && (previous.delivery !== null || previous.lost) };
}
