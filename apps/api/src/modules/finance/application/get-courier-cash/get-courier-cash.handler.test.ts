import { v7 as uuidv7 } from "uuid";
import { describe, expect, it } from "vitest";
import { journalEntryFixture } from "../../../../../test/contracts/journal-repository.contract.js";
import { InMemoryJournalRepository } from "../../../../../test/fakes/in-memory-journal.repository.js";
import { Money } from "../../../../shared-kernel/index.js";
import { courierAccount, platformAccount } from "../../domain/account.js";
import { GetCourierCash } from "./get-courier-cash.handler.js";

const usd = (cents: number) => {
  const result = Money.fromCents(cents);
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
};

describe("GetCourierCash: tope de deuda", () => {
  it.each([
    ["debe un centavo menos que el tope", "debit", 1999, true],
    ["llega justo al tope", "debit", 2000, false],
    ["tiene mucho dinero a favor", "credit", 5000, true],
  ] as const)("%s", async (_name, side, cents, expected) => {
    const journal = new InMemoryJournalRepository();
    const courier = uuidv7();
    const other = side === "debit" ? "credit" : "debit";
    await journal.append(
      journalEntryFixture([
        { account: courierAccount(courier), direction: side, amount: usd(cents) },
        { account: platformAccount("platform_cash"), direction: other, amount: usd(cents) },
      ]),
    );
    const cash = new GetCourierCash(journal, usd(2000));
    expect(await cash.canAccept(courier)).toBe(expected);
    expect((await cash.execute(courier)).canAccept).toBe(expected);
  });

  it("sin movimientos puede aceptar", async () => {
    const cash = new GetCourierCash(new InMemoryJournalRepository(), usd(2000));
    expect(await cash.execute(uuidv7())).toMatchObject({ balance: { side: "settled" }, canAccept: true, movements: [] });
  });
});
