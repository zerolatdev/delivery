import type { Money } from "../../../shared-kernel/index.js";
import { type AccountRef, courierAccount, platformAccount } from "./account.js";
import type { JournalLine } from "./journal-entry.js";
import type { OrderTerms } from "./order-terms.js";

/** Quién asume la comida de una entrega fallida: el comercio la devolvió al repartidor, o la plataforma. */
export type FoodCostPayer = "platform" | "merchant";

const debit = (account: AccountRef, amount: Money): JournalLine => ({ account, direction: "debit", amount });
const credit = (account: AccountRef, amount: Money): JournalLine => ({ account, direction: "credit", amount });
/** Sin líneas en cero; si no queda ninguna, no hay nada que asentar. */
const nonZero = (lines: JournalLine[]) => lines.filter((l) => !l.amount.isZero());

/** El repartidor pagó la comida al comercio con su dinero. */
export const pickedUpLines = (terms: OrderTerms, courierId: string): JournalLine[] =>
  nonZero([
    debit(platformAccount("food_in_transit"), terms.merchantPayout),
    credit(courierAccount(courierId), terms.merchantPayout),
  ]);

/** Cobró el total al cliente; el envío es suyo, así que solo responde por la comida. */
export const deliveredLines = (terms: OrderTerms, courierId: string): JournalLine[] =>
  nonZero([
    debit(courierAccount(courierId), terms.subtotal),
    credit(platformAccount("food_in_transit"), terms.merchantPayout),
    credit(platformAccount("commission_revenue"), terms.commission),
  ]);

/** No se entregó: el repartidor nunca pierde lo que adelantó. */
export const failedLines = (terms: OrderTerms, courierId: string, paidBy: FoodCostPayer): JournalLine[] =>
  nonZero([
    debit(paidBy === "merchant" ? courierAccount(courierId) : platformAccount("failed_delivery_loss"), terms.merchantPayout),
    credit(platformAccount("food_in_transit"), terms.merchantPayout),
  ]);
