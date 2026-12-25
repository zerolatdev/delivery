import type { DomainEvent } from "../../src/shared-kernel/index.js";
import { domainError, err, ok, type Result } from "../../src/shared-kernel/index.js";
import { type OrderTimelineEntry, toDomainEvent } from "../../src/modules/orders/domain/order-events.js";
import { Order, type OrderId, type OrderState } from "../../src/modules/orders/domain/order.js";
import type {
  ConcurrentModification,
  OrderListFilter,
  OrderRepository,
  OrderSummary,
  PlacementKey,
  PlacementKeyTaken,
} from "../../src/modules/orders/domain/ports/order.repository.js";

interface Stored {
  state: OrderState;
  requestHash: string;
  placementKey: string;
  timeline: (OrderTimelineEntry & { idempotencyKey: string | null })[];
}

export class InMemoryOrderRepository implements OrderRepository {
  private readonly orders = new Map<string, Stored>();
  /** Lo que el adaptador real escribiría en el outbox. */
  readonly published: DomainEvent[] = [];

  async findById(id: OrderId): Promise<Order | null> {
    const stored = this.orders.get(id);
    return stored ? Order.restore(stored.state) : null;
  }

  async findByPlacementKey(customerId: string, key: string): Promise<{ order: Order; requestHash: string } | null> {
    for (const s of this.orders.values()) {
      if (s.state.customerId === customerId && s.placementKey === key) {
        return { order: Order.restore(s.state), requestHash: s.requestHash };
      }
    }
    return null;
  }

  async create(order: Order, placement: PlacementKey): Promise<Result<void, PlacementKeyTaken>> {
    const events = order.pullPendingEvents();
    if (await this.findByPlacementKey(order.state.customerId, placement.key)) {
      return err(domainError("conflict", "PLACEMENT_KEY_TAKEN", "Ya existe un pedido con esta clave"));
    }
    this.orders.set(order.state.id, {
      state: order.state,
      requestHash: placement.requestHash,
      placementKey: placement.key,
      timeline: [],
    });
    this.append(order, events, null);
    return ok(undefined);
  }

  async save(order: Order, idempotencyKey: string | null): Promise<Result<void, ConcurrentModification>> {
    const events = order.pullPendingEvents();
    if (events.length === 0) return ok(undefined);
    const stored = this.orders.get(order.state.id);
    if (!stored || stored.state.seq !== order.state.seq - events.length) {
      return err(domainError("conflict", "CONCURRENT_MODIFICATION", "El pedido cambió mientras se procesaba"));
    }
    stored.state = order.state;
    this.append(order, events, idempotencyKey);
    return ok(undefined);
  }

  async hasTransition(orderId: OrderId, idempotencyKey: string): Promise<boolean> {
    return this.orders.get(orderId)?.timeline.some((e) => e.idempotencyKey === idempotencyKey) ?? false;
  }

  async timeline(orderId: OrderId): Promise<OrderTimelineEntry[]> {
    return (this.orders.get(orderId)?.timeline ?? []).map(({ idempotencyKey: _key, ...entry }) => entry);
  }

  async listSummaries(filter: OrderListFilter): Promise<OrderSummary[]> {
    const after = filter.after;
    return [...this.orders.values()]
      .map(({ state: s }) => ({
        id: s.id as string,
        storeId: s.storeId,
        storeName: s.storeName,
        status: s.status,
        totalCents: s.pricing.total.cents,
        itemCount: s.lines.reduce((n, l) => n + l.quantity, 0),
        createdAt: s.createdAt,
      }))
      .filter((o) => {
        if (filter.by === "any") return true;
        return "storeId" in filter.by ? o.storeId === filter.by.storeId : this.orders.get(o.id)?.state.customerId === filter.by.customerId;
      })
      .filter((o) => !filter.status || o.status === filter.status)
      .filter((o) => !filter.statusIn || filter.statusIn.includes(o.status))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || (a.id < b.id ? 1 : -1))
      .filter((o) => !after || o.createdAt < after.createdAt || (o.createdAt.getTime() === after.createdAt.getTime() && o.id < after.id))
      .slice(0, filter.limit);
  }

  async findOverdueForResponse(now: Date, limit: number): Promise<OrderId[]> {
    return [...this.orders.values()]
      .map((o) => o.state)
      .filter((s) => s.status === "PLACED" && s.merchantResponseDueAt !== null && s.merchantResponseDueAt <= now)
      .sort((a, b) => a.merchantResponseDueAt!.getTime() - b.merchantResponseDueAt!.getTime())
      .slice(0, limit)
      .map((s) => s.id);
  }

  private append(order: Order, events: OrderTimelineEntry[], idempotencyKey: string | null): void {
    const s = order.state;
    const stored = this.orders.get(s.id);
    if (!stored) throw new Error("pedido inexistente");
    stored.timeline.push(...events.map((e, i) => ({ ...e, idempotencyKey: i === events.length - 1 ? idempotencyKey : null })));
    const ref = { id: s.id, storeId: s.storeId, customerId: s.customerId, totalCents: s.pricing.total.cents };
    this.published.push(...events.flatMap((e) => toDomainEvent(ref, e) ?? []));
  }
}
