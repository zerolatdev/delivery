import type { EventSubscriber, PublishedEvent } from "../../../../platform/outbox/index.js";
import { ORDER_DELIVERED, ORDER_PICKED_UP, orderStatusChangedPayloadSchema } from "../../../orders/index.js";
import type { PostOrderEntries } from "./post-order-entries.handler.js";

export class PostEntriesOnOrderMoneyFact implements EventSubscriber {
  readonly name = "finance.post_order_entries";
  readonly eventTypes = [ORDER_PICKED_UP, ORDER_DELIVERED];

  constructor(private readonly post: PostOrderEntries) {}

  async handle(event: PublishedEvent): Promise<void> {
    const { orderId, courierId } = orderStatusChangedPayloadSchema.parse(event.payload);
    const type = event.type === ORDER_PICKED_UP ? "picked_up" : "delivered";
    await this.post.execute({ type, orderId, courierId, occurredAt: event.occurredAt });
  }
}
