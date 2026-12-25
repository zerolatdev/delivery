import type { OrderReasonCode } from "@delivery/shared";
import { and, asc, desc, eq, lte, type SQL } from "drizzle-orm";
import { sql } from "drizzle-orm";
import { v7 as uuidv7 } from "uuid";
import type { DbExecutor } from "../../../../platform/db/index.js";
import type { OutboxWriter } from "../../../../platform/outbox/index.js";
import { domainError, err, Money, ok, type Result } from "../../../../shared-kernel/index.js";
import { type OrderTimelineEntry, toDomainEvent } from "../../domain/order-events.js";
import { Order, type OrderId, type OrderState } from "../../domain/order.js";
import type {
  ConcurrentModification,
  OrderListFilter,
  OrderRepository,
  OrderSummary,
  PlacementKey,
  PlacementKeyTaken,
} from "../../domain/ports/order.repository.js";
import { orderEvents, orderLines, orders } from "./orders.schema.js";

type OrderRow = typeof orders.$inferSelect;
type LineRow = typeof orderLines.$inferSelect;
type EventRow = typeof orderEvents.$inferSelect;

// Lo guardado ya pasó por el dominio: un monto inválido es una fila corrupta (bug), no un error de negocio.
function money(cents: number): Money {
  const m = Money.fromCents(cents);
  if (!m.ok) throw new Error(`Monto inválido en orders: ${cents}`);
  return m.value;
}

function toOrder(row: OrderRow, lines: LineRow[]): Order {
  const state: OrderState = {
    id: row.id as OrderId,
    customerId: row.customerId,
    storeId: row.storeId,
    storeName: row.storeName,
    vertical: row.vertical,
    lines: lines.map((l) => ({
      productId: l.productId,
      name: l.nameSnapshot,
      unitPrice: money(l.unitPriceCents),
      options: l.options.map((o) => ({ optionId: o.optionId, name: o.name, priceDelta: money(o.priceDeltaCents) })),
      quantity: l.quantity,
      note: l.note,
      lineTotal: money(l.lineTotalCents),
    })),
    pricing: {
      subtotal: money(row.subtotalCents),
      deliveryFee: money(row.deliveryFeeCents),
      serviceFee: money(row.serviceFeeCents),
      discount: money(row.discountCents),
      total: money(row.totalCents),
    },
    paymentMethod: row.paymentMethod,
    cashChangeFor: row.cashChangeForCents === null ? null : money(row.cashChangeForCents),
    deliveryAddress: { ...row.deliveryAddress, location: row.deliveryPoint },
    customerNote: row.customerNote,
    status: row.status,
    seq: row.seq,
    merchantResponseDueAt: row.merchantResponseDueAt,
    estimatedReadyAt: row.estimatedReadyAt,
    createdAt: row.createdAt,
  };
  return Order.restore(state);
}

const toEntry = (row: EventRow): OrderTimelineEntry => ({
  seq: row.seq,
  type: row.type,
  fromStatus: row.fromStatus,
  toStatus: row.toStatus,
  actor: { type: row.actorType, id: row.actorId },
  reasonCode: row.reasonCode as OrderReasonCode | null,
  note: row.note,
  payload: row.payload,
  occurredAt: row.occurredAt,
});

export class DrizzleOrderRepository implements OrderRepository {
  constructor(
    private readonly executor: DbExecutor,
    private readonly outbox: OutboxWriter,
  ) {}

  async findById(id: OrderId): Promise<Order | null> {
    const db = this.executor.get();
    const [row] = await db.select().from(orders).where(eq(orders.id, id));
    if (!row) return null;
    const lines = await db.select().from(orderLines).where(eq(orderLines.orderId, id)).orderBy(asc(orderLines.lineNo));
    return toOrder(row, lines);
  }

  async findByPlacementKey(customerId: string, key: string): Promise<{ order: Order; requestHash: string } | null> {
    const [row] = await this.executor
      .get()
      .select({ id: orders.id, requestHash: orders.requestHash })
      .from(orders)
      .where(and(eq(orders.customerId, customerId), eq(orders.idempotencyKey, key)));
    const order = row && (await this.findById(row.id as OrderId));
    return order ? { order, requestHash: row.requestHash } : null;
  }

  async create(order: Order, placement: PlacementKey): Promise<Result<void, PlacementKeyTaken>> {
    const tx = this.executor.requireTx();
    const s = order.state;
    const events = order.pullPendingEvents();
    // ON CONFLICT en vez de capturar 23505: la transacción sigue usable para leer el pedido existente.
    const inserted = await tx
      .insert(orders)
      .values({
        id: s.id,
        customerId: s.customerId,
        storeId: s.storeId,
        storeName: s.storeName,
        vertical: s.vertical,
        status: s.status,
        seq: s.seq,
        paymentMethod: s.paymentMethod,
        cashChangeForCents: s.cashChangeFor?.cents ?? null,
        subtotalCents: s.pricing.subtotal.cents,
        deliveryFeeCents: s.pricing.deliveryFee.cents,
        serviceFeeCents: s.pricing.serviceFee.cents,
        discountCents: s.pricing.discount.cents,
        totalCents: s.pricing.total.cents,
        deliveryAddress: {
          label: s.deliveryAddress.label,
          reference: s.deliveryAddress.reference,
          street: s.deliveryAddress.street,
          neighborhood: s.deliveryAddress.neighborhood,
        },
        deliveryPoint: s.deliveryAddress.location,
        customerNote: s.customerNote,
        merchantResponseDueAt: s.merchantResponseDueAt,
        estimatedReadyAt: s.estimatedReadyAt,
        idempotencyKey: placement.key,
        requestHash: placement.requestHash,
        createdAt: s.createdAt,
      })
      .onConflictDoNothing({ target: [orders.customerId, orders.idempotencyKey] })
      .returning({ id: orders.id });
    if (inserted.length === 0) {
      return err(domainError("conflict", "PLACEMENT_KEY_TAKEN", "Ya existe un pedido con esta clave"));
    }
    await tx.insert(orderLines).values(
      s.lines.map((l, i) => ({
        orderId: s.id,
        lineNo: i + 1,
        productId: l.productId,
        nameSnapshot: l.name,
        unitPriceCents: l.unitPrice.cents,
        quantity: l.quantity,
        options: l.options.map((o) => ({ optionId: o.optionId, name: o.name, priceDeltaCents: o.priceDelta.cents })),
        lineTotalCents: l.lineTotal.cents,
        note: l.note,
      })),
    );
    await this.appendEvents(order, events, null);
    return ok(undefined);
  }

  async save(order: Order, idempotencyKey: string | null): Promise<Result<void, ConcurrentModification>> {
    const tx = this.executor.requireTx();
    const events = order.pullPendingEvents();
    if (events.length === 0) return ok(undefined);
    const s = order.state;
    // Control optimista: solo escribe si nadie avanzó el pedido desde que se leyó.
    const updated = await tx
      .update(orders)
      .set({ status: s.status, seq: s.seq, estimatedReadyAt: s.estimatedReadyAt, updatedAt: sql`now()` })
      .where(and(eq(orders.id, s.id), eq(orders.seq, s.seq - events.length)))
      .returning({ id: orders.id });
    if (updated.length === 0) {
      return err(domainError("conflict", "CONCURRENT_MODIFICATION", "El pedido cambió mientras se procesaba"));
    }
    await this.appendEvents(order, events, idempotencyKey);
    return ok(undefined);
  }

  async hasTransition(orderId: OrderId, idempotencyKey: string): Promise<boolean> {
    const rows = await this.executor
      .get()
      .select({ seq: orderEvents.seq })
      .from(orderEvents)
      .where(and(eq(orderEvents.orderId, orderId), eq(orderEvents.idempotencyKey, idempotencyKey)));
    return rows.length > 0;
  }

  async timeline(orderId: OrderId): Promise<OrderTimelineEntry[]> {
    const rows = await this.executor.get().select().from(orderEvents).where(eq(orderEvents.orderId, orderId)).orderBy(asc(orderEvents.seq));
    return rows.map(toEntry);
  }

  async listSummaries(filter: OrderListFilter): Promise<OrderSummary[]> {
    const conditions: SQL[] = [];
    if (filter.by !== "any") {
      conditions.push("storeId" in filter.by ? eq(orders.storeId, filter.by.storeId) : eq(orders.customerId, filter.by.customerId));
    }
    if (filter.status) conditions.push(eq(orders.status, filter.status));
    if (filter.after) {
      // sql.param codifica la fecha según la columna: postgres.js no acepta un Date crudo.
      const createdAt = sql.param(filter.after.createdAt, orders.createdAt);
      conditions.push(sql`(${orders.createdAt}, ${orders.id}) < (${createdAt}, ${filter.after.id})`);
    }
    return this.executor
      .get()
      .select({
        id: orders.id,
        storeId: orders.storeId,
        storeName: orders.storeName,
        status: orders.status,
        totalCents: orders.totalCents,
        itemCount: sql<number>`(select coalesce(sum(${orderLines.quantity}), 0) from ${orderLines} where ${orderLines.orderId} = ${orders.id})::int`,
        createdAt: orders.createdAt,
      })
      .from(orders)
      .where(and(...conditions))
      .orderBy(desc(orders.createdAt), desc(orders.id))
      .limit(filter.limit);
  }

  async findOverdueForResponse(now: Date, limit: number): Promise<OrderId[]> {
    // Usa el índice parcial orders_response_due_idx (WHERE status = 'PLACED').
    const rows = await this.executor
      .get()
      .select({ id: orders.id })
      .from(orders)
      .where(and(eq(orders.status, "PLACED"), lte(orders.merchantResponseDueAt, now)))
      .orderBy(asc(orders.merchantResponseDueAt))
      .limit(limit);
    return rows.map((r) => r.id as OrderId);
  }

  /** `order_events` + outbox en la misma transacción. La clave de la acción va en el último evento (el del comando). */
  private async appendEvents(order: Order, events: OrderTimelineEntry[], idempotencyKey: string | null): Promise<void> {
    const s = order.state;
    await this.executor.requireTx().insert(orderEvents).values(
      events.map((e, i) => ({
        id: uuidv7(),
        orderId: s.id,
        seq: e.seq,
        type: e.type,
        fromStatus: e.fromStatus,
        toStatus: e.toStatus,
        actorType: e.actor.type,
        actorId: e.actor.id,
        reasonCode: e.reasonCode,
        note: e.note,
        payload: { ...e.payload },
        idempotencyKey: i === events.length - 1 ? idempotencyKey : null,
        occurredAt: e.occurredAt,
      })),
    );
    const ref = { id: s.id, storeId: s.storeId, customerId: s.customerId, totalCents: s.pricing.total.cents };
    await this.outbox.append(events.flatMap((e) => toDomainEvent(ref, e) ?? []));
  }
}
