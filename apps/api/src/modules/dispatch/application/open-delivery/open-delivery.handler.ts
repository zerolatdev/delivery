import { Delivery } from "../../domain/delivery.js";
import type { DeliveryRepository } from "../../domain/ports/delivery.repository.js";
import type { DeliverySource } from "../../domain/ports/delivery-source.js";

/**
 * Abre la entrega cuando el comercio acepta el pedido (D9): queda visible para los repartidores en
 * turno. Idempotente: una entrega por pedido. Corre dentro de la transacción del relay del outbox.
 */
export class OpenDelivery {
  constructor(
    private readonly deliveries: DeliveryRepository,
    private readonly source: DeliverySource,
    private readonly newId: () => string,
  ) {}

  async execute(orderId: string, now: Date): Promise<void> {
    if (await this.deliveries.findByOrderId(orderId)) return;
    const input = await this.source.forOrder(orderId);
    // Un pedido aceptado siempre existe: si no, es un bug y el relay lo reintenta y lo deja visible.
    if (!input) throw new Error(`No se encontraron los datos de entrega del pedido ${orderId}`);
    // Los eventos pueden llegar desordenados (reintentos): si el pedido ya se canceló, no hay nada que repartir.
    if (input === "not_awaiting_pickup") return;
    await this.deliveries.create(Delivery.open({ id: this.newId(), ...input }, now));
  }
}
