import { v7 as uuidv7 } from "uuid";
import { beforeAll, describe, expect, it } from "vitest";
import { type JournalLine, JournalEntry } from "../../src/modules/finance/domain/journal-entry.js";
import { deliveredLines, failedLines, pickedUpLines } from "../../src/modules/finance/domain/order-postings.js";
import { createOrderTerms } from "../../src/modules/finance/domain/order-terms.js";
import type { JournalRepository } from "../../src/modules/finance/domain/ports/journal.repository.js";
import { Money } from "../../src/shared-kernel/index.js";

const usd = (cents: number) => {
  const result = Money.fromCents(cents);
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
};
/** Comida $12, envío $3, comisión 10 %: el repartidor paga 1080 al local. */
const terms = createOrderTerms({
  orderId: uuidv7(),
  storeId: uuidv7(),
  subtotal: usd(1200),
  deliveryFee: usd(300),
  commissionBps: 1000,
});

export function journalEntryFixture(lines: JournalLine[], idempotencyKey: string = uuidv7(), occurredAt = new Date("2026-12-25T17:00:00.000Z")): JournalEntry {
  const entry = JournalEntry.create({
    id: uuidv7(),
    kind: "order_picked_up",
    idempotencyKey,
    orderId: terms.orderId,
    note: null,
    createdBy: null,
    occurredAt,
    lines,
  });
  if (!entry.ok) throw new Error(entry.error.message);
  return entry.value;
}
export const pickupLines = (courierId: string) => pickedUpLines(terms, courierId);

// Suite de contrato (regla L de CLAUDE.md): el fake y el adaptador real deben pasarla igual.
export function journalRepositoryContract(name: string, setup: () => Promise<JournalRepository>): void {
  describe(`${name} cumple el contrato de JournalRepository`, () => {
    let repo: JournalRepository;
    beforeAll(async () => {
      repo = await setup();
    });

    it("un repartidor sin asientos está al día", async () => {
      expect(await repo.courierBalance(uuidv7())).toEqual({ side: "settled", amount: usd(0) });
    });

    it("suma los asientos de cada repartidor por separado", async () => {
      const courier = uuidv7();
      const other = uuidv7();
      expect(await repo.append(journalEntryFixture(pickupLines(courier)))).toBe("inserted");
      expect(await repo.courierBalance(courier)).toEqual({ side: "in_favor", amount: usd(1080) });

      await repo.append(journalEntryFixture(pickupLines(other)));
      await repo.append(journalEntryFixture(deliveredLines(terms, courier)));
      expect(await repo.courierBalance(courier)).toEqual({ side: "owes", amount: usd(120) });
      expect(await repo.courierBalance(other)).toEqual({ side: "in_favor", amount: usd(1080) });
    });

    it("lista los movimientos del repartidor, el más reciente primero y con límite", async () => {
      const courier = uuidv7();
      const at = (minute: number) => new Date(Date.UTC(2026, 11, 25, 17, minute));
      await repo.append(journalEntryFixture(deliveredLines(terms, courier), uuidv7(), at(30)));
      await repo.append(journalEntryFixture(pickupLines(courier), uuidv7(), at(10)));
      await repo.append(journalEntryFixture(pickupLines(uuidv7()), uuidv7(), at(40)));
      const movements = await repo.courierMovements(courier, 10);
      expect(movements.map((m) => [m.direction, m.amount.cents, m.occurredAt])).toEqual([
        ["debit", 1200, at(30)],
        ["credit", 1080, at(10)],
      ]);
      expect(movements[0]).toMatchObject({ orderId: terms.orderId, kind: "order_picked_up" });
      expect(await repo.courierMovements(courier, 1)).toHaveLength(1);
    });

    it("lista solo a quienes tienen saldo, primero el que más debe", async () => {
      const [inFavor, owes, settled] = [uuidv7(), uuidv7(), uuidv7()];
      await repo.append(journalEntryFixture(pickupLines(inFavor)));
      await repo.append(journalEntryFixture(deliveredLines(terms, owes)));
      await repo.append(journalEntryFixture(pickupLines(settled)));
      await repo.append(journalEntryFixture(failedLines(terms, settled, "merchant")));
      const ours = (await repo.openCourierBalances()).filter((b) => [inFavor, owes, settled].includes(b.courierId));
      expect(ours).toEqual([
        { courierId: owes, side: "owes", amount: usd(1200) },
        { courierId: inFavor, side: "in_favor", amount: usd(1080) },
      ]);
    });

    it("una clave repetida no duplica dinero", async () => {
      const courier = uuidv7();
      const key = `picked-up:${uuidv7()}`;
      expect(await repo.append(journalEntryFixture(pickupLines(courier), key))).toBe("inserted");
      expect(await repo.append(journalEntryFixture(pickupLines(courier), key))).toBe("duplicate");
      expect(await repo.courierOfEntry(key)).toBe(courier);
      expect(await repo.findCourierLine(key)).toMatchObject({ direction: "credit", amount: usd(1080) });
      expect(await repo.findCourierLine("otra")).toBeNull();
      expect(await repo.courierOfEntry("picked-up:otro")).toBeNull();
      expect(await repo.courierBalance(courier)).toEqual({ side: "in_favor", amount: usd(1080) });
    });
  });
}
