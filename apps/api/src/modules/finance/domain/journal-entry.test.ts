import { describe, expect, it } from "vitest";
import { Money } from "../../../shared-kernel/index.js";
import { courierAccount, platformAccount } from "./account.js";
import { type JournalLine, JournalEntry } from "./journal-entry.js";

const usd = (cents: number) => {
  const result = Money.fromCents(cents);
  if (!result.ok) throw new Error(`monto inválido: ${cents}`);
  return result.value;
};
const debit = (cents: number): JournalLine => ({ account: platformAccount("platform_cash"), direction: "debit", amount: usd(cents) });
const credit = (cents: number): JournalLine => ({ account: courierAccount("courier-1"), direction: "credit", amount: usd(cents) });

const create = (lines: JournalLine[]) =>
  JournalEntry.create({
    id: "entry-1",
    kind: "courier_payment",
    idempotencyKey: "courier-payment:1",
    orderId: null,
    note: null,
    createdBy: "admin-1",
    occurredAt: new Date("2026-12-25T17:00:00.000Z"),
    lines,
  });

describe("JournalEntry", () => {
  it("acepta un asiento cuadrado", () => {
    const result = create([debit(120), credit(100), credit(20)]);
    expect(result.ok && result.value.state.lines).toHaveLength(3);
  });

  it.each([
    ["sin líneas", []],
    ["una sola línea", [debit(120)]],
    ["débitos distintos de créditos", [debit(120), credit(119)]],
    ["una línea en cero", [debit(120), credit(120), credit(0)]],
    ["todo en el mismo lado", [debit(60), debit(60)]],
  ])("rechaza %s", (_name, lines) => {
    const result = create(lines);
    expect(!result.ok && result.error.code).toBe("UNBALANCED_ENTRY");
  });

  it("no cambia si se modifica la lista original", () => {
    const lines = [debit(120), credit(120)];
    const result = create(lines);
    lines.pop();
    expect(result.ok && result.value.state.lines).toHaveLength(2);
  });
});
