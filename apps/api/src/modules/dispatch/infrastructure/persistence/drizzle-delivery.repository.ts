import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { v7 as uuidv7 } from "uuid";
import { type DbExecutor, isUniqueViolation } from "../../../../platform/db/index.js";
import type { OutboxWriter } from "../../../../platform/outbox/index.js";
import type { DomainEvent } from "../../../../shared-kernel/index.js";
import { domainError, err, Money, ok, type Result } from "../../../../shared-kernel/index.js";
import { Delivery, type DeliveryTimelineEntry } from "../../domain/delivery.js";
import { ACTIVE_STATUSES } from "../../domain/delivery-status.js";
import type {
  ConcurrentModification,
  DeliveryAlreadyExists,
  DeliveryRepository,
} from "../../domain/ports/delivery.repository.js";
import { COURIER_ASSIGNED, DELIVERY_CANCELLED, DELIVERY_OPENED, type DeliveryEventPayload } from "../../public-events.js";
import { deliveries, deliveryEvents } from "./dispatch.schema.js";

type Row = typeof deliveries.$inferSelect;

function toDelivery(row: Row): Delivery {
  const money = (cents: number): Money => {
    const result = Money.fromCents(cents);
    if (!result.ok) throw new Error(`Monto inválido en la entrega ${row.id}`);
    return result.value;
  };
  return Delivery.restore({
    id: row.id,
    orderId: row.orderId,
    customerId: row.customerId,
    merchantName: row.merchantName,
    pickup: row.pickupPoint,
    dropoff: {
      location: row.dropoffPoint,
      reference: row.dropoffReference,
      street: row.dropoffStreet,
      neighborhood: row.dropoffNeighborhood,
    },
    cashToCollect: money(row.cashToCollectCents),
    merchantPayout: row.merchantPayoutCents === null ? null : money(row.merchantPayoutCents),
    status: row.status,
    courierId: row.courierId,
    version: row.version,
    openedAt: row.openedAt,
    assignedAt: row.assignedAt,
    pickedUpAt: row.pickedUpAt,
  });
}

/** Hecho público de una transición, si lo hay (con el estado posterior de la entrega). */
function toDomainEvent(delivery: Delivery, entry: DeliveryTimelineEntry): DomainEvent | null {
  const s = delivery.state;
  const type =
    entry.toStatus === "OPEN"
      ? DELIVERY_OPENED
      : entry.toStatus === "ASSIGNED"
        ? COURIER_ASSIGNED
        : entry.toStatus === "CANCELLED" && entry.fromStatus === "ASSIGNED"
          ? DELIVERY_CANCELLED
          : null;
  if (!type) return null;
  const payload: DeliveryEventPayload = {
    deliveryId: s.id,
    orderId: s.orderId,
    customerId: s.customerId,
    courierId: type === COURIER_ASSIGNED ? entry.actor.id : type === DELIVERY_CANCELLED ? s.courierId : null,
  };
  return { type, version: 1, aggregateType: "delivery", aggregateId: s.id, occurredAt: entry.occurredAt, payload };
}

export class DrizzleDeliveryRepository implements DeliveryRepository {
  constructor(
    private readonly executor: DbExecutor,
    private readonly outbox: OutboxWriter,
  ) {}

  async findById(id: string): Promise<Delivery | null> {
    const [row] = await this.executor.get().select().from(deliveries).where(eq(deliveries.id, id));
    return row ? toDelivery(row) : null;
  }

  async findByOrderId(orderId: string): Promise<Delivery | null> {
    const [row] = await this.executor.get().select().from(deliveries).where(eq(deliveries.orderId, orderId));
    return row ? toDelivery(row) : null;
  }

  async findActiveFor(courierId: string): Promise<Delivery | null> {
    const [row] = await this.executor
      .get()
      .select()
      .from(deliveries)
      .where(and(eq(deliveries.courierId, courierId), inArray(deliveries.status, [...ACTIVE_STATUSES])));
    return row ? toDelivery(row) : null;
  }

  async listOpen(limit: number): Promise<Delivery[]> {
    const rows = await this.executor
      .get()
      .select()
      .from(deliveries)
      .where(eq(deliveries.status, "OPEN"))
      .orderBy(asc(deliveries.openedAt), asc(deliveries.id))
      .limit(limit);
    return rows.map(toDelivery);
  }

  async create(delivery: Delivery): Promise<Result<void, DeliveryAlreadyExists>> {
    const tx = this.executor.requireTx();
    const s = delivery.state;
    // ON CONFLICT en vez de capturar 23505: la transacción sigue usable.
    const inserted = await tx
      .insert(deliveries)
      .values({
        id: s.id,
        orderId: s.orderId,
        customerId: s.customerId,
        merchantName: s.merchantName,
        pickupPoint: s.pickup,
        dropoffPoint: s.dropoff.location,
        dropoffReference: s.dropoff.reference,
        dropoffStreet: s.dropoff.street,
        dropoffNeighborhood: s.dropoff.neighborhood,
        cashToCollectCents: s.cashToCollect.cents,
        merchantPayoutCents: s.merchantPayout?.cents ?? null,
        status: s.status,
        courierId: s.courierId,
        version: s.version,
        openedAt: s.openedAt,
        assignedAt: s.assignedAt,
        pickedUpAt: s.pickedUpAt,
      })
      .onConflictDoNothing({ target: deliveries.orderId })
      .returning({ id: deliveries.id });
    const events = delivery.pullPendingEvents();
    if (inserted.length === 0) {
      return err(domainError("conflict", "DELIVERY_ALREADY_EXISTS", "El pedido ya tiene una entrega"));
    }
    await this.appendEvents(delivery, events, null);
    return ok(undefined);
  }

  async save(delivery: Delivery, idempotencyKey: string | null): Promise<Result<void, ConcurrentModification>> {
    const tx = this.executor.requireTx();
    const s = delivery.state;
    const events = delivery.pullPendingEvents();
    if (events.length === 0) return ok(undefined);
    // Control optimista: solo escribe si nadie avanzó la entrega desde que se leyó. El índice de
    // capacidad (una entrega en curso por repartidor) también cuenta como escritura concurrente.
    const updated = await tx
      .update(deliveries)
      .set({
        status: s.status,
        courierId: s.courierId,
        version: s.version,
        assignedAt: s.assignedAt,
        pickedUpAt: s.pickedUpAt,
        updatedAt: sql`now()`,
      })
      .where(and(eq(deliveries.id, s.id), eq(deliveries.version, s.version - events.length)))
      .returning({ id: deliveries.id })
      .catch((error: unknown) => {
        if (isUniqueViolation(error, "deliveries_courier_active_uq")) return [];
        throw error;
      });
    if (updated.length === 0) {
      return err(domainError("conflict", "CONCURRENT_MODIFICATION", "La entrega cambió mientras se procesaba"));
    }
    await this.appendEvents(delivery, events, idempotencyKey);
    return ok(undefined);
  }

  async hasTransition(deliveryId: string, idempotencyKey: string): Promise<boolean> {
    const rows = await this.executor
      .get()
      .select({ id: deliveryEvents.id })
      .from(deliveryEvents)
      .where(and(eq(deliveryEvents.deliveryId, deliveryId), eq(deliveryEvents.idempotencyKey, idempotencyKey)));
    return rows.length > 0;
  }

  /** `delivery_events` + outbox en la misma transacción. La clave de la acción va en el último evento (el del comando). */
  private async appendEvents(delivery: Delivery, events: DeliveryTimelineEntry[], idempotencyKey: string | null): Promise<void> {
    const s = delivery.state;
    const firstVersion = s.version - events.length + 1;
    await this.executor.requireTx().insert(deliveryEvents).values(
      events.map((e, i) => ({
        id: uuidv7(),
        deliveryId: s.id,
        version: firstVersion + i,
        fromStatus: e.fromStatus,
        toStatus: e.toStatus,
        actorType: e.actor.type,
        actorId: e.actor.id,
        reasonCode: e.reasonCode,
        note: e.note,
        idempotencyKey: i === events.length - 1 ? idempotencyKey : null,
        occurredAt: e.occurredAt,
      })),
    );
    await this.outbox.append(events.flatMap((e) => toDomainEvent(delivery, e) ?? []));
  }
}
