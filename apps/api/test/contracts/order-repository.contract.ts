import { v7 as uuidv7 } from "uuid";
import { beforeAll, describe, expect, it } from "vitest";
import { Order, type OrderId } from "../../src/modules/orders/domain/order.js";
import type { OrderRepository } from "../../src/modules/orders/domain/ports/order.repository.js";
import { GeoPoint, Money } from "../../src/shared-kernel/index.js";

function unwrap<T>(r: { ok: true; value: T } | { ok: false; error: { message: string } }): T {
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
}
const usd = (cents: number) => unwrap(Money.fromCents(cents));
const now = new Date("2026-12-04T17:00:00.000Z");
const later = (min: number) => new Date(now.getTime() + min * 60_000);

/** Pedido recién confirmado (PLACED, seq 1) de un cliente nuevo. */
export function orderFixture(customerId = uuidv7()): Order {
  return unwrap(
    Order.place(
      {
        id: uuidv7() as OrderId,
        customerId,
        storeId: uuidv7(),
        storeName: "Asadero El Zumbeño",
        vertical: "restaurant",
        lines: [
          {
            productId: uuidv7(),
            name: "Pollo asado",
            unitPrice: usd(500),
            options: [{ optionId: uuidv7(), name: "Extra queso", priceDelta: usd(75) }],
            quantity: 2,
            note: "Sin cebolla",
          },
          { productId: uuidv7(), name: "Cola", unitPrice: usd(100), options: [], quantity: 1, note: null },
        ],
        deliveryFee: usd(150),
        cashChangeFor: usd(2000),
        deliveryAddress: {
          label: "Casa",
          location: unwrap(GeoPoint.create(-4.8686, -79.1325)),
          reference: "Frente al parque central",
          street: "Av. 12 de Febrero",
          neighborhood: null,
        },
        customerNote: "Tocar el timbre",
        merchantResponseMinutes: 5,
      },
      now,
    ),
  );
}

export interface OrderRepositoryHarness {
  repo: OrderRepository;
  /** Tipos de los eventos escritos en el outbox para el pedido, en orden. */
  outboxTypes(orderId: string): Promise<string[]>;
}

const merchant = { type: "merchant", id: uuidv7() } as const;

// Suite de contrato (regla L de CLAUDE.md): el fake y el adaptador real deben pasarla igual.
export function orderRepositoryContract(name: string, setup: () => Promise<OrderRepositoryHarness>): void {
  describe(`${name} cumple el contrato de OrderRepository`, () => {
    let h: OrderRepositoryHarness;
    beforeAll(async () => {
      h = await setup();
    });

    const placed = async () => {
      const order = orderFixture();
      unwrap(await h.repo.create(order, { key: uuidv7(), requestHash: "hash-1" }));
      return order;
    };

    it("crea y lee el pedido completo con su línea de tiempo y el evento orders.placed", async () => {
      const order = await placed();
      expect((await h.repo.findById(order.state.id))?.state).toEqual(order.state);
      expect((await h.repo.timeline(order.state.id)).map((e) => [e.seq, e.type, e.toStatus])).toEqual([[1, "place", "PLACED"]]);
      expect(await h.outboxTypes(order.state.id)).toEqual(["orders.placed"]);
    });

    it("devuelve null si el pedido no existe", async () => {
      expect(await h.repo.findById(uuidv7() as OrderId)).toBeNull();
      expect(await h.repo.findByPlacementKey(uuidv7(), "x")).toBeNull();
    });

    it("una clave de confirmación repetida no crea otro pedido", async () => {
      const customerId = uuidv7();
      const first = orderFixture(customerId);
      unwrap(await h.repo.create(first, { key: "key-1", requestHash: "hash-a" }));
      const retry = await h.repo.create(orderFixture(customerId), { key: "key-1", requestHash: "hash-b" });
      expect(retry.ok || retry.error.code).toBe("PLACEMENT_KEY_TAKEN");
      const found = await h.repo.findByPlacementKey(customerId, "key-1");
      expect([found?.order.state.id, found?.requestHash]).toEqual([first.state.id, "hash-a"]);
    });

    it("guarda una transición con su clave y publica el hecho", async () => {
      const order = (await h.repo.findById((await placed()).state.id))!;
      unwrap(order.apply(merchant, { type: "merchant.accept", prepMinutes: 20 }, later(1)));
      unwrap(await h.repo.save(order, "accept-key"));

      expect((await h.repo.findById(order.state.id))?.state).toMatchObject({ status: "ACCEPTED", seq: 2, estimatedReadyAt: later(21) });
      expect((await h.repo.timeline(order.state.id))[1]).toEqual({
        seq: 2,
        type: "merchant.accept",
        fromStatus: "PLACED",
        toStatus: "ACCEPTED",
        actor: merchant,
        reasonCode: null,
        note: null,
        payload: { prepMinutes: 20 },
        occurredAt: later(1),
      });
      expect(await h.repo.hasTransition(order.state.id, "accept-key")).toBe(true);
      expect(await h.repo.hasTransition(order.state.id, "otra")).toBe(false);
      expect(await h.outboxTypes(order.state.id)).toEqual(["orders.placed", "orders.accepted"]);
    });

    it("una anotación queda en la línea de tiempo pero no en el outbox", async () => {
      const order = (await h.repo.findById((await placed()).state.id))!;
      order.apply(merchant, { type: "merchant.accept", prepMinutes: 20 }, later(1));
      order.apply(merchant, { type: "merchant.update_eta", prepMinutes: 30 }, later(2));
      unwrap(await h.repo.save(order, null));
      expect((await h.repo.timeline(order.state.id)).map((e) => e.type)).toEqual(["place", "merchant.accept", "merchant.update_eta"]);
      expect(await h.outboxTypes(order.state.id)).toEqual(["orders.placed", "orders.accepted"]);
    });

    it("detecta dos escrituras concurrentes sobre el mismo pedido", async () => {
      const id = (await placed()).state.id;
      const a = (await h.repo.findById(id))!;
      const b = (await h.repo.findById(id))!;
      a.apply(merchant, { type: "merchant.accept", prepMinutes: 20 }, later(1));
      b.apply(merchant, { type: "merchant.reject", reasonCode: "TOO_BUSY" }, later(1));
      unwrap(await h.repo.save(a, null));
      const second = await h.repo.save(b, null);
      expect(second.ok || second.error.code).toBe("CONCURRENT_MODIFICATION");
      expect((await h.repo.findById(id))?.state).toMatchObject({ status: "ACCEPTED", seq: 2 });
      expect(await h.outboxTypes(id)).toEqual(["orders.placed", "orders.accepted"]);
    });

    it("lista resúmenes del cliente, más recientes primero, paginando sin saltos con fechas empatadas", async () => {
      const customerId = uuidv7();
      const created = [orderFixture(customerId), orderFixture(customerId), orderFixture(customerId)];
      for (const o of created) unwrap(await h.repo.create(o, { key: uuidv7(), requestHash: "h" }));
      const expected = created.map((o) => o.state.id).sort().reverse(); // misma fecha: desempata el id

      const first = await h.repo.listSummaries({ by: { customerId }, limit: 2 });
      expect(first.map((o) => o.id)).toEqual(expected.slice(0, 2));
      expect(first[0]).toMatchObject({ storeName: "Asadero El Zumbeño", status: "PLACED", totalCents: 1400, itemCount: 3 });
      const last = first[1]!;
      const second = await h.repo.listSummaries({ by: { customerId }, after: { createdAt: last.createdAt, id: last.id }, limit: 2 });
      expect(second.map((o) => o.id)).toEqual(expected.slice(2));
    });

    it("filtra por comercio y por estado", async () => {
      const order = (await h.repo.findById((await placed()).state.id))!;
      const storeId = order.state.storeId;
      expect((await h.repo.listSummaries({ by: { storeId }, limit: 10 })).map((o) => o.id)).toEqual([order.state.id]);
      order.apply(merchant, { type: "merchant.accept", prepMinutes: 20 }, later(1));
      unwrap(await h.repo.save(order, null));
      expect(await h.repo.listSummaries({ by: { storeId }, status: "PLACED", limit: 10 })).toEqual([]);
      expect((await h.repo.listSummaries({ by: "any", status: "ACCEPTED", limit: 50 })).map((o) => o.id)).toContain(order.state.id);
      expect((await h.repo.listSummaries({ by: { storeId }, status: "ACCEPTED", limit: 10 })).map((o) => o.status)).toEqual(["ACCEPTED"]);
    });

    it("filtra por varios estados a la vez", async () => {
      const order = (await h.repo.findById((await placed()).state.id))!;
      const by = { storeId: order.state.storeId };
      expect((await h.repo.listSummaries({ by, statusIn: ["PLACED", "ACCEPTED"], limit: 10 })).map((o) => o.id)).toEqual([order.state.id]);
      expect(await h.repo.listSummaries({ by, statusIn: ["ACCEPTED", "READY_FOR_PICKUP"], limit: 10 })).toEqual([]);
    });

    it("encuentra solo los PLACED con el plazo del comercio vencido", async () => {
      const due = later(5); // plazo del fixture: now + 5 min
      const pending = await placed();
      const accepted = (await h.repo.findById((await placed()).state.id))!;
      accepted.apply(merchant, { type: "merchant.accept", prepMinutes: 20 }, later(1));
      unwrap(await h.repo.save(accepted, null));

      const atDeadline = await h.repo.findOverdueForResponse(due, 1000);
      expect(atDeadline).toContain(pending.state.id);
      expect(atDeadline).not.toContain(accepted.state.id);
      expect(await h.repo.findOverdueForResponse(new Date(due.getTime() - 1), 1000)).not.toContain(pending.state.id);
    });
  });
}
