/** «Paga con»: vacío = sin cambio. Acepta "20", "20,50", "20.5" o "$20". */
export type CashInput = { kind: "none" } | { kind: "amount"; cents: number } | { kind: "invalid" };

export function parseCash(raw: string): CashInput {
  const text = raw.replace(/[$\s]/g, "");
  if (text === "") return { kind: "none" };
  const match = /^(\d{1,4})(?:[.,](\d{1,2}))?$/.exec(text);
  if (!match) return { kind: "invalid" };
  const cents = Number(match[1]) * 100 + Number((match[2] ?? "0").padEnd(2, "0"));
  return { kind: "amount", cents };
}

/** Error del campo, o `null` si se puede confirmar. */
export function cashError(input: CashInput, totalCents: number): "invalid" | "tooLow" | null {
  if (input.kind === "invalid") return "invalid";
  if (input.kind === "amount" && input.cents < totalCents) return "tooLow";
  return null;
}

const BILLS = [500, 1_000, 2_000, 5_000, 10_000];

/** Billete con el que probablemente paga: el menor mayor que el total (si es igual, es «Exacto»). */
export function suggestedBill(totalCents: number): CashInput {
  const bill = BILLS.find((b) => b > totalCents);
  return bill === undefined ? { kind: "none" } : { kind: "amount", cents: bill };
}
