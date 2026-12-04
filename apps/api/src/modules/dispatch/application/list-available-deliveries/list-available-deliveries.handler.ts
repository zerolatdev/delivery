import { err, ok, type Result } from "../../../../shared-kernel/index.js";
import type { Delivery } from "../../domain/delivery.js";
import { type CourierOffline, courierOffline } from "../../domain/errors.js";
import type { AvailabilityRepository } from "../../domain/ports/availability.repository.js";
import type { DeliveryRepository } from "../../domain/ports/delivery.repository.js";

const MAX_LISTED = 50;

/** Entregas que el repartidor puede tomar: solo en turno y sin otra entrega en curso (capacidad 1). */
export class ListAvailableDeliveries {
  constructor(
    private readonly deliveries: DeliveryRepository,
    private readonly availability: AvailabilityRepository,
  ) {}

  async execute(courierId: string): Promise<Result<Delivery[], CourierOffline>> {
    if (!(await this.availability.openSince(courierId))) return err(courierOffline());
    if (await this.deliveries.findActiveFor(courierId)) return ok([]);
    return ok(await this.deliveries.listOpen(MAX_LISTED));
  }
}
