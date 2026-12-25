import { type DomainError, domainError } from "../../../shared-kernel/index.js";

export type DeliveryNotFound = DomainError<"DELIVERY_NOT_FOUND">;
export type DeliveryTransitionNotAllowed = DomainError<"DELIVERY_TRANSITION_NOT_ALLOWED">;
export type AlreadyAssigned = DomainError<"ALREADY_ASSIGNED">;
export type DeliveryError = DeliveryNotFound | DeliveryTransitionNotAllowed | AlreadyAssigned;

/** También para una entrega ajena: no se revela que existe. */
export const deliveryNotFound = (): DeliveryNotFound =>
  domainError("not_found", "DELIVERY_NOT_FOUND", "Entrega no encontrada");
export const transitionNotAllowed = (from: string, to: string): DeliveryTransitionNotAllowed =>
  domainError("conflict", "DELIVERY_TRANSITION_NOT_ALLOWED", `No se puede pasar de ${from} a ${to}`);
export const alreadyAssigned = (): AlreadyAssigned =>
  domainError("conflict", "ALREADY_ASSIGNED", "Otro repartidor ya tomó esta entrega");

export type CourierOffline = DomainError<"COURIER_OFFLINE">;
export type CashLimitReached = DomainError<"CASH_LIMIT_REACHED">;
export type HasActiveDelivery = DomainError<"HAS_ACTIVE_DELIVERY">;

export const courierOffline = (): CourierOffline =>
  domainError("conflict", "COURIER_OFFLINE", "Entra en turno para ver y tomar entregas");
export const cashLimitReached = (): CashLimitReached =>
  domainError("conflict", "CASH_LIMIT_REACHED", "Entrega el efectivo pendiente para aceptar más pedidos");
export const hasActiveDelivery = (message = "Ya tienes una entrega en curso"): HasActiveDelivery =>
  domainError("conflict", "HAS_ACTIVE_DELIVERY", message);
