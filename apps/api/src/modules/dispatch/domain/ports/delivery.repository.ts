import type { DomainError, Result } from "../../../../shared-kernel/index.js";
import type { Delivery } from "../delivery.js";

export type DeliveryAlreadyExists = DomainError<"DELIVERY_ALREADY_EXISTS">;
/** Otro proceso cambió la entrega entre la lectura y la escritura (p. ej. dos repartidores aceptando a la vez). */
export type ConcurrentModification = DomainError<"CONCURRENT_MODIFICATION">;

/**
 * Persiste el agregado y su línea de tiempo (`delivery_events`, solo inserción) en la transacción
 * activa (UnitOfWork). `deliveries.status` y `version` solo cambian aquí.
 */
export interface DeliveryRepository {
  findById(id: string): Promise<Delivery | null>;
  findByOrderId(orderId: string): Promise<Delivery | null>;
  /** La entrega en curso del repartidor (ASSIGNED o PICKED_UP), si tiene. */
  findActiveFor(courierId: string): Promise<Delivery | null>;
  /** Entregas abiertas, las más antiguas primero. */
  listOpen(limit: number): Promise<Delivery[]>;
  /** Una entrega por pedido: si ya existe (reentrega del evento), no escribe nada. */
  create(delivery: Delivery): Promise<Result<void, DeliveryAlreadyExists>>;
  /** Guarda las transiciones pendientes si nadie escribió desde la lectura. */
  save(delivery: Delivery, idempotencyKey: string | null): Promise<Result<void, ConcurrentModification>>;
  /** ¿Ya se registró una acción con esta clave sobre la entrega? (reintento tras un corte de señal). */
  hasTransition(deliveryId: string, idempotencyKey: string): Promise<boolean>;
}

export const DELIVERY_REPOSITORY = Symbol("DELIVERY_REPOSITORY");
