import { type DomainError, domainError, err, Money, ok, type Result } from "../../../shared-kernel/index.js";

export type InvalidOrder = DomainError<"INVALID_ORDER">;
export const invalidOrder = (message: string): InvalidOrder => domainError("invalid", "INVALID_ORDER", message);

export interface OrderLineOption {
  readonly optionId: string;
  readonly name: string;
  readonly priceDelta: Money;
}

/** Copia del producto al momento del pedido: si el comercio cambia el menú, el pedido no cambia. */
export interface OrderLine {
  readonly productId: string;
  readonly name: string;
  readonly unitPrice: Money;
  readonly options: readonly OrderLineOption[];
  readonly quantity: number;
  readonly note: string | null;
  readonly lineTotal: Money;
}

export type OrderLineInput = Omit<OrderLine, "lineTotal">;

/** `lineTotal = (precio + Σ recargos) × cantidad`, en centavos enteros. */
export function createOrderLine(input: OrderLineInput): Result<OrderLine, InvalidOrder> {
  if (!Number.isInteger(input.quantity) || input.quantity < 1 || input.quantity > 50) {
    return err(invalidOrder("Cantidad: 1-50"));
  }
  const name = input.name.trim();
  if (name.length === 0) return err(invalidOrder("Línea sin nombre de producto"));
  const note = input.note?.trim() || null;
  if (note && note.length > 140) return err(invalidOrder("Nota de la línea: hasta 140 caracteres"));
  const unit = input.unitPrice.add(Money.sum(input.options.map((o) => o.priceDelta)));
  return ok({ ...input, name, note, lineTotal: unit.multiply(input.quantity) });
}
