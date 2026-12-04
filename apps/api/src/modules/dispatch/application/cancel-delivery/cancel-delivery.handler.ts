import type { DeliveryRepository } from "../../domain/ports/delivery.repository.js";

/** El pedido se canceló antes del retiro: la entrega deja de estar disponible (o se le quita al repartidor). */
export class CancelDelivery {
  constructor(private readonly deliveries: DeliveryRepository) {}

  async execute(orderId: string, now: Date): Promise<void> {
    const delivery = await this.deliveries.findByOrderId(orderId);
    if (!delivery) return; // cancelado antes de que se abriera la entrega
    const cancelled = delivery.cancel("ORDER_CANCELLED", now);
    // orders no permite cancelar después del retiro; si pasa, es un bug: que el relay lo deje visible.
    if (!cancelled.ok) throw new Error(`No se pudo cancelar la entrega ${delivery.state.id}: ${cancelled.error.code}`);
    const saved = await this.deliveries.save(delivery, null);
    // Alguien la cambió a la vez (p. ej. un repartidor aceptó): el relay reintenta con la versión nueva.
    if (!saved.ok) throw new Error(`La entrega ${delivery.state.id} cambió mientras se cancelaba`);
  }
}
