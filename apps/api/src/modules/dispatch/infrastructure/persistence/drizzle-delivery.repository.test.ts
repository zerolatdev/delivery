import { asc, eq } from "drizzle-orm";
import { v7 as uuidv7 } from "uuid";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb } from "../../../../../test/test-db.js";
import type { Db } from "../../../../platform/db/index.js";
import { DbExecutor, DrizzleUnitOfWork } from "../../../../platform/db/unit-of-work.js";
import { DrizzleOutboxWriter } from "../../../../platform/outbox/outbox-writer.js";
import { GeoPoint, Money, ok } from "../../../../shared-kernel/index.js";
import { Delivery } from "../../domain/delivery.js";
import { DrizzleDeliveryRepository } from "./drizzle-delivery.repository.js";
import { deliveryEvents } from "./dispatch.schema.js";

const must = <T>(r: { ok: true; value: T } | { ok: false }): T => {
  if (!r.ok) throw new Error("se esperaba ok");
  return r.value;
};
const t0 = new Date("2026-12-04T15:00:00Z");
const later = (minutes: number) => new Date(t0.getTime() + minutes * 60_000);

/** Drizzle envuelve el error del driver: el mensaje de Postgres está en `cause`. */
async function pgError(query: Promise<unknown>): Promise<string> {
  try {
    await query;
    return "sin error";
  } catch (e) {
    return String((e as { cause?: { message?: string } }).cause?.message ?? e);
  }
}

describe("DrizzleDeliveryRepository (PGlite + PostGIS)", () => {
  let db: Db;
  let close: () => Promise<void>;
  let repo: DrizzleDeliveryRepository;
  let uow: DrizzleUnitOfWork;
  const inTx = <T>(work: () => Promise<T>) =>
    uow.run(async () => ok(await work())).then((r) => must(r));

  const newDelivery = (openedAt = t0, merchantPayout: Money | null = must(Money.fromCents(1080))) =>
    Delivery.open(
      {
        id: uuidv7(),
        orderId: uuidv7(),
        customerId: uuidv7(),
        merchantName: "Asadero El Cerro",
        pickup: must(GeoPoint.create(-4.8686, -79.1325)),
        dropoff: { location: must(GeoPoint.create(-4.87, -79.13)), reference: "Casa verde", street: "Calle 12 de Febrero", neighborhood: "Central" },
        cashToCollect: must(Money.fromCents(1250)),
        merchantPayout,
      },
      openedAt,
    );
  async function stored(delivery = newDelivery()) {
    must(await inTx(() => repo.create(delivery)));
    return delivery;
  }
  const versionsOf = async (deliveryId: string) =>
    db
      .select({ version: deliveryEvents.version, to: deliveryEvents.toStatus, key: deliveryEvents.idempotencyKey })
      .from(deliveryEvents)
      .where(eq(deliveryEvents.deliveryId, deliveryId))
      .orderBy(asc(deliveryEvents.version));

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    const executor = new DbExecutor(db);
    repo = new DrizzleDeliveryRepository(executor, new DrizzleOutboxWriter(executor));
    uow = new DrizzleUnitOfWork(db);
  });
  afterAll(() => close());

  it("conserva lo que se paga al local; una entrega antigua queda en null", async () => {
    const current = await stored();
    const legacy = await stored(newDelivery(t0, null));
    expect((await repo.findById(current.state.id))!.state.merchantPayout?.cents).toBe(1080);
    expect((await repo.findById(legacy.state.id))!.state.merchantPayout).toBeNull();
  });

  it("guarda y lee la entrega con puntos, dirección y efectivo", async () => {
    const delivery = await stored();
    const read = await repo.findById(delivery.state.id);
    expect(read?.state).toEqual(delivery.state);
    expect((await repo.findByOrderId(delivery.state.orderId))?.state.id).toBe(delivery.state.id);
    expect(await versionsOf(delivery.state.id)).toEqual([{ version: 1, to: "OPEN", key: null }]);
  });

  it("una entrega por pedido: crearla otra vez (reentrega del evento) no escribe nada", async () => {
    const first = await stored();
    const again = Delivery.open({ ...first.state, id: uuidv7() }, later(1));
    const result = await inTx(() => repo.create(again));
    expect(result.ok ? null : result.error.code).toBe("DELIVERY_ALREADY_EXISTS");
    expect(await repo.findById(again.state.id)).toBeNull();
  });

  it("guarda transiciones con versión creciente y la clave de idempotencia en el último hecho", async () => {
    const delivery = await stored();
    const courier = uuidv7();
    must(delivery.accept(courier, later(1)));
    must(delivery.confirmPickup(courier, later(5)));
    must(await inTx(() => repo.save(delivery, "clave-1")));

    expect(await versionsOf(delivery.state.id)).toEqual([
      { version: 1, to: "OPEN", key: null },
      { version: 2, to: "ASSIGNED", key: null },
      { version: 3, to: "PICKED_UP", key: "clave-1" },
    ]);
    expect(await repo.hasTransition(delivery.state.id, "clave-1")).toBe(true);
    expect(await repo.hasTransition(delivery.state.id, "otra")).toBe(false);
    expect((await repo.findActiveFor(courier))?.state).toMatchObject({ id: delivery.state.id, status: "PICKED_UP", version: 3 });
  });

  it("dos repartidores aceptan a la vez: gana el primero que guarda, el otro recibe CONCURRENT_MODIFICATION", async () => {
    const { id } = (await stored()).state;
    const [ana, luis] = [uuidv7(), uuidv7()];
    const copyA = (await repo.findById(id))!;
    const copyB = (await repo.findById(id))!;
    must(copyA.accept(ana, later(1)));
    must(copyB.accept(luis, later(1)));

    must(await inTx(() => repo.save(copyA, null)));
    const second = await inTx(() => repo.save(copyB, null));
    expect(second.ok ? null : second.error.code).toBe("CONCURRENT_MODIFICATION");
    expect((await repo.findById(id))?.state.courierId).toBe(ana);
  });

  it("un repartidor no puede tener dos entregas en curso: el índice único lo impide y se informa como concurrencia", async () => {
    const ana = uuidv7();
    const first = await stored();
    must(first.accept(ana, later(1)));
    must(await inTx(() => repo.save(first, null)));
    const second = await stored();
    must(second.accept(ana, later(2)));
    const result = await inTx(() => repo.save(second, null));
    expect(result.ok ? null : result.error.code).toBe("CONCURRENT_MODIFICATION");
  });

  it("lista las abiertas, las más antiguas primero", async () => {
    const newer = await stored(newDelivery(later(-1)));
    const older = await stored(newDelivery(later(-30)));
    const ids = (await repo.listOpen(100)).map((d) => d.state.id);
    expect(ids.indexOf(older.state.id)).toBeLessThan(ids.indexOf(newer.state.id));
  });

  it("delivery_events es solo inserción", async () => {
    const { id } = (await stored()).state;
    expect(await pgError(db.update(deliveryEvents).set({ note: "x" }).where(eq(deliveryEvents.deliveryId, id)))).toMatch(/solo inserción/);
    expect(await pgError(db.delete(deliveryEvents).where(eq(deliveryEvents.deliveryId, id)))).not.toBe("sin error");
  });
});
