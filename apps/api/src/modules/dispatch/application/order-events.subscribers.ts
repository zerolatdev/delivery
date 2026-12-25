import type { EventSubscriber, PublishedEvent } from "../../../platform/outbox/index.js";
import { ORDER_ACCEPTED, ORDER_CANCELLED, orderStatusChangedPayloadSchema } from "../../orders/index.js";
import type { CancelDelivery } from "./cancel-delivery/cancel-delivery.handler.js";
import type { OpenDelivery } from "./open-delivery/open-delivery.handler.js";

export class OpenDeliveryOnOrderAccepted implements EventSubscriber {
  readonly name = "dispatch.open_delivery";
  readonly eventTypes = [ORDER_ACCEPTED];

  constructor(private readonly open: OpenDelivery) {}

  async handle(event: PublishedEvent): Promise<void> {
    const { orderId } = orderStatusChangedPayloadSchema.parse(event.payload);
    await this.open.execute(orderId, event.occurredAt);
  }
}

export class CancelDeliveryOnOrderCancelled implements EventSubscriber {
  readonly name = "dispatch.cancel_delivery";
  readonly eventTypes = [ORDER_CANCELLED];

  constructor(private readonly cancel: CancelDelivery) {}

  async handle(event: PublishedEvent): Promise<void> {
    const { orderId, fromStatus } = orderStatusChangedPayloadSchema.parse(event.payload);
    // Administración cerró una entrega fallida: para dispatch ya había terminado.
    if (fromStatus === "DELIVERY_FAILED") return;
    await this.cancel.execute(orderId, event.occurredAt);
  }
}
