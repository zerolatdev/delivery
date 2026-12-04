import type { PositionBatchResponse } from "@delivery/shared";
import { type DomainError, domainError, err, ok, type Result } from "../../../../shared-kernel/index.js";
import type { DeliveryRepository } from "../../domain/ports/delivery.repository.js";
import type { PositionStore } from "../../domain/ports/position-store.js";
import { type PositionFix, screenFixes } from "../../domain/tracking/position-fix.js";

export type NoActiveDelivery = DomainError<"NO_ACTIVE_DELIVERY">;

/**
 * Guarda la ubicación del repartidor solo mientras tiene una entrega en curso (D13, minimización
 * LOPDP): sin entrega se rechaza todo el lote, diga lo que diga la app.
 */
export class RecordPositions {
  constructor(
    private readonly deliveries: DeliveryRepository,
    private readonly positions: PositionStore,
  ) {}

  async execute(courierId: string, fixes: readonly PositionFix[], receivedAt: Date): Promise<Result<PositionBatchResponse, NoActiveDelivery>> {
    const active = await this.deliveries.findActiveFor(courierId);
    if (!active) {
      return err(domainError("conflict", "NO_ACTIVE_DELIVERY", "La ubicación solo se envía durante una entrega"));
    }
    const { kept, inaccurate, clockAhead } = screenFixes(fixes, receivedAt);
    if (kept.length > 0) await this.positions.record(courierId, active.state.id, kept, receivedAt);
    return ok({ accepted: kept.length, rejected: { inaccurate, clockAhead } });
  }
}
