import { z } from "zod";
import type { UnitOfWork } from "../../../../platform/db/index.js";
import { type DomainError, err, ok, type Result } from "../../../../shared-kernel/index.js";
import type { Delivery } from "../../domain/delivery.js";
import {
  alreadyAssigned,
  cashLimitReached,
  type CourierOffline,
  courierOffline,
  type DeliveryError,
  deliveryNotFound,
  type HasActiveDelivery,
  hasActiveDelivery,
} from "../../domain/errors.js";
import type { AvailabilityRepository } from "../../domain/ports/availability.repository.js";
import type { CashEligibility } from "../../domain/ports/cash-eligibility.js";
import type { DeliveryRepository } from "../../domain/ports/delivery.repository.js";
import type { OrderProgress } from "../../domain/ports/order-progress.js";

export type AcceptDeliveryError = DeliveryError | CourierOffline | HasActiveDelivery | DomainError;

export interface AcceptDeliveryDeps {
  readonly uow: UnitOfWork;
  readonly deliveries: DeliveryRepository;
  readonly availability: AvailabilityRepository;
  readonly orders: OrderProgress;
  readonly cash: CashEligibility;
}

/**
 * "Primero que acepta" (D9). La carrera entre repartidores la resuelve el bloqueo optimista del
 * repositorio; el perdedor recibe ALREADY_ASSIGNED. El pedido se anota en la misma transacción.
 */
export class AcceptDelivery {
  constructor(private readonly deps: AcceptDeliveryDeps) {}

  async execute(courierId: string, deliveryId: string, idempotencyKey: string, now: Date): Promise<Result<Delivery, AcceptDeliveryError>> {
    const { uow, deliveries, availability, orders, cash } = this.deps;
    if (!z.uuid().safeParse(deliveryId).success) return err(deliveryNotFound());
    const id = deliveryId.toLowerCase();

    // Reintento tras un corte de señal: si ya se aplicó con esta clave y es suya, responde igual.
    if (await deliveries.hasTransition(id, idempotencyKey)) {
      const done = await deliveries.findById(id);
      if (done && done.state.courierId === courierId) return ok(done);
    }
    if (!(await availability.openSince(courierId))) return err(courierOffline());
    if (await deliveries.findActiveFor(courierId)) return err(hasActiveDelivery());
    if (!(await cash.canTakeCash(courierId))) return err(cashLimitReached());

    return uow.run(async (): Promise<Result<Delivery, AcceptDeliveryError>> => {
      const delivery = await deliveries.findById(id);
      if (!delivery) return err(deliveryNotFound());
      const accepted = delivery.accept(courierId, now);
      if (!accepted.ok) return accepted;
      const saved = await deliveries.save(delivery, idempotencyKey);
      if (!saved.ok) return err(alreadyAssigned());
      const noted = await orders.courierAssigned(delivery.state.orderId, courierId);
      if (!noted.ok) return noted;
      return ok(delivery);
    });
  }
}
