import { createHash } from "node:crypto";
import type { PlaceOrderRequest } from "@delivery/shared";
import type { UnitOfWork } from "../../../../platform/db/index.js";
import { type DomainError, domainError, err, Money, ok, type Result } from "../../../../shared-kernel/index.js";
import type { InvalidOrder } from "../../domain/order-line.js";
import { Order, type OrderId } from "../../domain/order.js";
import type { OrderRepository } from "../../domain/ports/order.repository.js";
import type { QuoteCheckout, QuoteCheckoutError } from "../quote-checkout/quote-checkout.handler.js";

export interface PlaceOrderDeps {
  readonly uow: UnitOfWork;
  readonly orders: OrderRepository;
  readonly quote: QuoteCheckout;
  readonly newOrderId: () => OrderId;
  readonly merchantResponseMinutes: number;
}

export type PlaceOrderError =
  | QuoteCheckoutError
  | InvalidOrder
  | DomainError<"IDEMPOTENCY_KEY_REUSED">
  | DomainError<"CHECKOUT_INVALID">
  | DomainError<"PRICE_CHANGED">;

export interface PlacedOrder {
  readonly order: Order;
  /** `false` si es el reintento de un pedido ya creado con la misma clave. */
  readonly created: boolean;
}

/** sha256 del cuerpo validado (Zod fija el orden de los campos): mismo request, misma huella. */
const fingerprint = (body: PlaceOrderRequest) => createHash("sha256").update(JSON.stringify(body)).digest("hex");

function replay(previous: { order: Order; requestHash: string }, hash: string): Result<PlacedOrder, PlaceOrderError> {
  if (previous.requestHash === hash) return ok({ order: previous.order, created: false });
  return err(domainError("rule_violation", "IDEMPOTENCY_KEY_REUSED", "La Idempotency-Key ya se usó con otro pedido"));
}

/**
 * Confirma el pedido de forma idempotente (regla 11). Vuelve a cotizar: si el total no es el que vio
 * el cliente responde PRICE_CHANGED y la app recotiza; nunca se cobra un total que el cliente no vio.
 */
export class PlaceOrder {
  constructor(private readonly deps: PlaceOrderDeps) {}

  async execute(customerId: string, idempotencyKey: string, body: PlaceOrderRequest, now: Date): Promise<Result<PlacedOrder, PlaceOrderError>> {
    const { orders } = this.deps;
    const hash = fingerprint(body);
    const previous = await orders.findByPlacementKey(customerId, idempotencyKey);
    if (previous) return replay(previous, hash);

    const quoted = await this.deps.quote.execute({ customerId, ...body }, now);
    if (!quoted.ok) return quoted;
    const { pricing, issues, store, lines, deliveryAddress } = quoted.value;
    if (!pricing || issues.length > 0) {
      const detail = issues.map((i) => i.code).join(", ") || "Carrito inválido";
      return err(domainError("rule_violation", "CHECKOUT_INVALID", detail));
    }
    if (pricing.total.cents !== body.expectedTotal.cents) {
      return err(domainError("conflict", "PRICE_CHANGED", "El total cambió; vuelve a cotizar antes de confirmar"));
    }

    const cashChangeFor = body.cashChangeFor ? Money.fromCents(body.cashChangeFor.cents) : null;
    if (cashChangeFor && !cashChangeFor.ok) return err(domainError("invalid", "INVALID_ORDER", cashChangeFor.error.message));
    const placed = Order.place(
      {
        id: this.deps.newOrderId(),
        customerId,
        storeId: store.id,
        storeName: store.name,
        vertical: store.vertical,
        lines,
        deliveryFee: pricing.deliveryFee,
        cashChangeFor: cashChangeFor && cashChangeFor.value,
        deliveryAddress,
        customerNote: body.customerNote ?? null,
        merchantResponseMinutes: this.deps.merchantResponseMinutes,
      },
      now,
    );
    if (!placed.ok) return placed;

    const order = placed.value;
    const saved = await this.deps.uow.run(() => orders.create(order, { key: idempotencyKey, requestHash: hash }));
    if (saved.ok) return ok({ order, created: true });
    // Dos reintentos simultáneos con la misma clave: el segundo devuelve lo que creó el primero.
    const winner = await orders.findByPlacementKey(customerId, idempotencyKey);
    if (!winner) throw new Error("Clave de pedido tomada pero sin pedido");
    return replay(winner, hash);
  }
}
