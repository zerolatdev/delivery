import type { EventSubscriber, PublishedEvent } from "../../../../platform/outbox/index.js";
import { ORDER_CANCELLED, ORDER_DELIVERED, ORDER_PICKED_UP, orderStatusChangedPayloadSchema } from "../../../orders/index.js";
import type { PostOrderEntries } from "./post-order-entries.handler.js";

export class PostEntriesOnOrderMoneyFact implements EventSubscriber {
  readonly name = "finance.post_order_entries";
  readonly eventTypes = [ORDER_PICKED_UP, ORDER_DELIVERED, ORDER_CANCELLED];

  constructor(private readonly post: PostOrderEntries) {}

  async handle(event: PublishedEvent): Promise<void> {
    const { orderId, courierId, fromStatus, foodCostPaidBy } = orderStatusChangedPayloadSchema.parse(event.payload);
    if (event.type === ORDER_CANCELLED) {
      if (fromStatus !== "DELIVERY_FAILED") return; // cancelado antes del retiro: nadie pagó nada
      if (!foodCostPaidBy) throw new Error(`Falta quién asume la comida del pedido ${orderId}`);
      return this.post.execute({ type: "failed", orderId, courierId, foodCostPaidBy, occurredAt: event.occurredAt });
    }
    const type = event.type === ORDER_PICKED_UP ? "picked_up" : "delivered";
    await this.post.execute({ type, orderId, courierId, occurredAt: event.occurredAt });
  }
}
