import type { DomainError, Result } from "../../../../shared-kernel/index.js";
import type { OrderTimelineEntry } from "../order-events.js";
import type { OrderStatus } from "../order-status.js";
import type { Order, OrderId } from "../order.js";

/** Clave de idempotencia del POST /v1/orders y huella del cuerpo (para detectar reuso con otro pedido). */
export interface PlacementKey {
  readonly key: string;
  readonly requestHash: string;
}

export type PlacementKeyTaken = DomainError<"PLACEMENT_KEY_TAKEN">;
/** Otro proceso cambió el pedido entre la lectura y la escritura: releer y reintentar. */
export type ConcurrentModification = DomainError<"CONCURRENT_MODIFICATION">;

/**
 * Persiste el agregado junto con su línea de tiempo y los eventos del outbox, en la transacción activa
 * (UnitOfWork). `orders.status` y `seq` solo cambian aquí.
 */
export interface OrderRepository {
  findById(id: OrderId): Promise<Order | null>;
  /** Pedido creado antes por el mismo cliente con esta clave (reintento del móvil). */
  findByPlacementKey(customerId: string, key: string): Promise<{ order: Order; requestHash: string } | null>;
  /** Inserta un pedido nuevo. Si la clave ya existe para el cliente (carrera de reintentos) no escribe nada. */
  create(order: Order, placement: PlacementKey): Promise<Result<void, PlacementKeyTaken>>;
  /**
   * Guarda las transiciones pendientes si nadie más escribió desde la lectura (`seq` esperado).
   * `idempotencyKey` (de la acción HTTP) queda en el evento para reconocer reintentos.
   */
  save(order: Order, idempotencyKey: string | null): Promise<Result<void, ConcurrentModification>>;
  /** ¿Ya se registró una acción con esta clave sobre el pedido? (reintento tras un corte de señal). */
  hasTransition(orderId: OrderId, idempotencyKey: string): Promise<boolean>;
  timeline(orderId: OrderId): Promise<OrderTimelineEntry[]>;
  /** Más recientes primero. */
  listSummaries(filter: OrderListFilter): Promise<OrderSummary[]>;
  /** Pedidos en PLACED cuyo plazo de respuesta del comercio ya venció, los más antiguos primero. */
  findOverdueForResponse(now: Date, limit: number): Promise<OrderId[]>;
}

/** Fila de un listado (bandeja del comercio, historial del cliente). */
export interface OrderSummary {
  readonly id: string;
  readonly storeId: string;
  readonly storeName: string;
  readonly status: OrderStatus;
  readonly totalCents: number;
  /** Unidades pedidas (suma de cantidades). */
  readonly itemCount: number;
  readonly createdAt: Date;
}

export interface OrderListFilter {
  readonly by: { readonly storeId: string } | { readonly customerId: string } | "any";
  readonly status?: OrderStatus;
  /** Cualquiera de estos estados. */
  readonly statusIn?: readonly OrderStatus[];
  /** Último elemento de la página anterior; el orden es `createdAt` y luego `id`, descendente. */
  readonly after?: { readonly createdAt: Date; readonly id: string };
  readonly limit: number;
}

export const ORDER_REPOSITORY = Symbol("ORDER_REPOSITORY");
