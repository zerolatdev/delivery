import type { OrderTrackingResponse } from "@delivery/shared";
import { z } from "zod";
import { err, ok, type Result } from "../../../../shared-kernel/index.js";
import { type DeliveryNotFound, deliveryNotFound } from "../../domain/errors.js";
import type { DeliveryRepository } from "../../domain/ports/delivery.repository.js";
import type { PositionStore } from "../../domain/ports/position-store.js";
import { isStale, naiveEtaSeconds } from "../../domain/tracking/eta.js";

/**
 * Seguimiento para el cliente dueño del pedido. La posición del repartidor solo se muestra con el
 * pedido en camino: antes del retiro, el repartidor no queda expuesto (minimización).
 */
export class GetDeliveryTracking {
  constructor(
    private readonly deliveries: DeliveryRepository,
    private readonly positions: PositionStore,
  ) {}

  async execute(customerId: string, orderId: string, now: Date): Promise<Result<OrderTrackingResponse, DeliveryNotFound>> {
    if (!z.uuid().safeParse(orderId).success) return err(deliveryNotFound());
    const delivery = await this.deliveries.findByOrderId(orderId.toLowerCase());
    // Otro cliente recibe lo mismo que un pedido inexistente: no se revela que existe.
    if (!delivery || delivery.state.customerId !== customerId) return err(deliveryNotFound());
    const { id, status, dropoff } = delivery.state;

    const latest = status === "PICKED_UP" ? await this.positions.latestFor(id) : null;
    if (!latest) return ok({ status, position: null, stale: false, etaSeconds: null });
    return ok({
      status,
      position: { location: { lat: latest.point.lat, lng: latest.point.lng }, recordedAt: latest.recordedAt.toISOString() },
      stale: isStale(latest.receivedAt, now),
      etaSeconds: naiveEtaSeconds(latest.point, dropoff.location),
    });
  }
}
