import type { ReleaseDeliveryRequest, ReportDeliveryFailureRequest } from "@delivery/shared";
import { z } from "zod";
import type { UnitOfWork } from "../../../../platform/db/index.js";
import { type DomainError, domainError, err, ok, type Result } from "../../../../shared-kernel/index.js";
import type { Delivery } from "../../domain/delivery.js";
import { deliveryNotFound } from "../../domain/errors.js";
import type { DeliveryRepository } from "../../domain/ports/delivery.repository.js";
import type { OrderProgress } from "../../domain/ports/order-progress.js";

export type CourierAction =
  | { readonly type: "pickup" }
  | { readonly type: "deliver"; readonly cashCollectedCents: number | null }
  | ({ readonly type: "fail" } & ReportDeliveryFailureRequest)
  | ({ readonly type: "release" } & ReleaseDeliveryRequest);

/**
 * Acciones del repartidor sobre su entrega (D3): la transición de dispatch y la del pedido van en la
 * misma transacción; si orders la rechaza (p. ej. el comercio no marcó listo, efectivo distinto del
 * total), no cambia nada. Devuelve la entrega en curso que le queda al repartidor (null al terminar).
 */
export class RunCourierAction {
  constructor(
    private readonly uow: UnitOfWork,
    private readonly deliveries: DeliveryRepository,
    private readonly orders: OrderProgress,
  ) {}

  async execute(
    courierId: string,
    deliveryId: string,
    idempotencyKey: string,
    action: CourierAction,
    now: Date,
  ): Promise<Result<Delivery | null, DomainError>> {
    if (!z.uuid().safeParse(deliveryId).success) return err(deliveryNotFound());
    const id = deliveryId.toLowerCase();
    // Reintento tras un corte de señal: ya se aplicó; responde con el estado actual del repartidor.
    if (await this.deliveries.hasTransition(id, idempotencyKey)) return ok(await this.deliveries.findActiveFor(courierId));

    const applied = await this.uow.run(async (): Promise<Result<void, DomainError>> => {
      const delivery = await this.deliveries.findById(id);
      if (!delivery) return err(deliveryNotFound());
      const changed = this.apply(delivery, courierId, action, now);
      if (!changed.ok) return changed;
      const saved = await this.deliveries.save(delivery, idempotencyKey);
      if (!saved.ok) return err(domainError("conflict", "CONCURRENT_MODIFICATION", "La entrega cambió; intenta de nuevo"));
      return this.notifyOrder(delivery.state.orderId, courierId, action);
    });
    if (!applied.ok) return applied;
    return ok(await this.deliveries.findActiveFor(courierId));
  }

  private apply(delivery: Delivery, courierId: string, action: CourierAction, now: Date) {
    switch (action.type) {
      case "pickup":
        return delivery.confirmPickup(courierId, now);
      case "deliver":
        return delivery.complete(courierId, now);
      case "fail":
        return delivery.fail(courierId, action, now);
      case "release":
        return delivery.release(courierId, action, now);
    }
  }

  private notifyOrder(orderId: string, courierId: string, action: CourierAction): Promise<Result<void, DomainError>> {
    switch (action.type) {
      case "pickup":
        return this.orders.pickedUp(orderId, courierId);
      case "deliver":
        return this.orders.delivered(orderId, courierId, action.cashCollectedCents);
      case "fail":
        return this.orders.deliveryFailed(orderId, courierId, { reasonCode: action.reasonCode, note: action.note });
      case "release":
        return this.orders.courierUnassigned(orderId);
    }
  }
}
