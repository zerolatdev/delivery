import { v7 as uuidv7 } from "uuid";
import { beforeEach, describe, expect, it } from "vitest";
import { InMemoryJournalRepository } from "../../../../../test/fakes/in-memory-journal.repository.js";
import { InMemoryOrderTermsRepository } from "../../../../../test/fakes/in-memory-order-terms.repository.js";
import { Money } from "../../../../shared-kernel/index.js";
import { createOrderTerms } from "../../domain/order-terms.js";
import { type OrderMoneyFact, PostOrderEntries } from "./post-order-entries.handler.js";

const usd = (cents: number) => {
  const result = Money.fromCents(cents);
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
};
const occurredAt = new Date("2026-12-25T17:00:00.000Z");

describe("PostOrderEntries", () => {
  let journal: InMemoryJournalRepository;
  let terms: InMemoryOrderTermsRepository;
  let post: PostOrderEntries;
  let orderId: string;
  let courierId: string;

  beforeEach(() => {
    journal = new InMemoryJournalRepository();
    terms = new InMemoryOrderTermsRepository();
    post = new PostOrderEntries(journal, terms, uuidv7);
    orderId = uuidv7();
    courierId = uuidv7();
  });

  const fixTerms = (subtotal: number) =>
    terms.insertIfAbsent(createOrderTerms({ orderId, storeId: uuidv7(), subtotal: usd(subtotal), deliveryFee: usd(300), commissionBps: 1000 }));
  const fact = (type: "picked_up" | "delivered", by: string | null = courierId): OrderMoneyFact => ({ type, orderId, courierId: by, occurredAt });
  const owes = (cents: number) => ({ side: "owes", amount: usd(cents) });

  it("al recoger queda a favor del repartidor; al entregar debe la comisión", async () => {
    await fixTerms(1200);
    await post.execute(fact("picked_up"));
    expect(await journal.courierBalance(courierId)).toEqual({ side: "in_favor", amount: usd(1080) });
    await post.execute(fact("delivered"));
    expect(await journal.courierBalance(courierId)).toEqual(owes(120));
  });

  it("los eventos repetidos no cambian el saldo", async () => {
    await fixTerms(1200);
    for (const type of ["picked_up", "picked_up", "delivered", "delivered"] as const) await post.execute(fact(type));
    expect(await journal.courierBalance(courierId)).toEqual(owes(120));
    expect(journal.entries).toHaveLength(2);
  });

  it("procesar la entrega antes que el retiro da el mismo saldo", async () => {
    await fixTerms(1200);
    await post.execute(fact("delivered"));
    await post.execute(fact("picked_up"));
    expect(await journal.courierBalance(courierId)).toEqual(owes(120));
  });

  it("si la entrega la confirma administración, usa el repartidor que recogió", async () => {
    await fixTerms(1200);
    await post.execute(fact("picked_up"));
    await post.execute(fact("delivered", null));
    expect(await journal.courierBalance(courierId)).toEqual(owes(120));
  });

  it("sin condiciones o sin saber quién recogió, falla para que el relay reintente", async () => {
    await expect(post.execute(fact("picked_up"))).rejects.toThrow(/condiciones/);
    await fixTerms(1200);
    await expect(post.execute(fact("delivered", null))).rejects.toThrow(/repartidor/);
    expect(journal.entries).toEqual([]);
  });

  it("un pedido con comida en cero no genera asientos ni falla", async () => {
    await fixTerms(0);
    await post.execute(fact("picked_up"));
    await post.execute(fact("delivered", null));
    expect(journal.entries).toEqual([]);
  });
});
