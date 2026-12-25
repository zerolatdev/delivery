import { type DomainError, domainError, err, ok, type Result } from "../../../../shared-kernel/index.js";
import type { OrderStatus } from "../../domain/order-status.js";
import type { OrderListFilter, OrderRepository, OrderSummary } from "../../domain/ports/order.repository.js";

export interface OrderPage {
  readonly orders: readonly OrderSummary[];
  /** Opaco para la app; `null` si no hay más. */
  readonly nextCursor: string | null;
}

export interface ListOrdersQuery {
  readonly by: OrderListFilter["by"];
  readonly status?: OrderStatus;
  readonly statusIn?: readonly OrderStatus[];
  readonly cursor?: string;
  readonly limit: number;
}

const encode = (o: OrderSummary) => Buffer.from(JSON.stringify([o.createdAt.toISOString(), o.id])).toString("base64url");

function decode(cursor: string): OrderListFilter["after"] | null {
  try {
    const [at, id] = JSON.parse(Buffer.from(cursor, "base64url").toString()) as unknown[];
    const createdAt = new Date(String(at));
    return typeof id === "string" && !Number.isNaN(createdAt.getTime()) ? { createdAt, id } : null;
  } catch {
    return null;
  }
}

/** Listado paginado por cursor (bandeja del comercio, historial del cliente). */
export class ListOrders {
  constructor(private readonly orders: OrderRepository) {}

  async execute(query: ListOrdersQuery): Promise<Result<OrderPage, DomainError<"VALIDATION_FAILED">>> {
    const after = query.cursor === undefined ? undefined : decode(query.cursor);
    if (after === null) return err(domainError("invalid", "VALIDATION_FAILED", "Cursor inválido"));
    // Uno de más para saber si hay otra página sin una consulta extra.
    const rows = await this.orders.listSummaries({ by: query.by, status: query.status, statusIn: query.statusIn, after, limit: query.limit + 1 });
    const page = rows.slice(0, query.limit);
    const last = page.at(-1);
    return ok({ orders: page, nextCursor: rows.length > query.limit && last ? encode(last) : null });
  }
}
