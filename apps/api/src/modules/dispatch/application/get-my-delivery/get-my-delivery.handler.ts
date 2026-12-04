import type { Delivery } from "../../domain/delivery.js";
import type { DeliveryRepository } from "../../domain/ports/delivery.repository.js";

/** La entrega en curso del repartidor, si tiene (la app la consulta al abrir). */
export class GetMyDelivery {
  constructor(private readonly deliveries: DeliveryRepository) {}

  execute(courierId: string): Promise<Delivery | null> {
    return this.deliveries.findActiveFor(courierId);
  }
}
