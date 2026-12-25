import type { Money } from "../../../shared-kernel/index.js";

/** Condiciones fijadas al abrir la entrega: un cambio de comisión no afecta a pedidos ya aceptados. */
export interface OrderTerms {
  readonly orderId: string;
  readonly storeId: string;
  readonly subtotal: Money;
  readonly deliveryFee: Money;
  readonly commissionBps: number;
  readonly commission: Money;
  /** Lo que el repartidor paga al comercio al recoger. */
  readonly merchantPayout: Money;
}

/** El pago al comercio es el resto, así comisión + pago siempre suman el subtotal. */
export function createOrderTerms(input: Omit<OrderTerms, "commission" | "merchantPayout">): OrderTerms {
  const commission = input.subtotal.percentBps(input.commissionBps);
  return { ...input, commission, merchantPayout: input.subtotal.subtract(commission) };
}
