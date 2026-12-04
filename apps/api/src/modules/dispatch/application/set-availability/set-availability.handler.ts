import type { CourierAvailabilityResponse } from "@delivery/shared";
import { type DomainError, domainError, err, ok, type Result } from "../../../../shared-kernel/index.js";
import type { AvailabilityRepository } from "../../domain/ports/availability.repository.js";
import type { DeliveryRepository } from "../../domain/ports/delivery.repository.js";

export type HasActiveDelivery = DomainError<"HAS_ACTIVE_DELIVERY">;

const view = (since: Date | null): CourierAvailabilityResponse => ({ online: since !== null, onlineSince: since?.toISOString() ?? null });

/** Entrar o salir de turno. Repetir el mismo valor no cambia nada (idempotente por naturaleza). */
export class SetAvailability {
  constructor(
    private readonly availability: AvailabilityRepository,
    private readonly deliveries: DeliveryRepository,
  ) {}

  async current(courierId: string): Promise<CourierAvailabilityResponse> {
    return view(await this.availability.openSince(courierId));
  }

  async execute(courierId: string, online: boolean, now: Date): Promise<Result<CourierAvailabilityResponse, HasActiveDelivery>> {
    if (online) return ok(view(await this.availability.open(courierId, now)));
    // Salir de turno con una entrega en curso dejaría el pedido sin repartidor.
    if (await this.deliveries.findActiveFor(courierId)) {
      return err(domainError("conflict", "HAS_ACTIVE_DELIVERY", "Termina o libera tu entrega antes de salir de turno"));
    }
    await this.availability.close(courierId, now);
    return ok(view(null));
  }
}
