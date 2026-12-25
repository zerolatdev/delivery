import type { ActiveDelivery, AvailableDelivery } from "@delivery/shared";
import type { Delivery } from "../../domain/delivery.js";
import { straightLineMeters } from "../../domain/distance.js";

const point = ({ lat, lng }: { lat: number; lng: number }) => ({ lat, lng });
const money = (cents: number) => ({ cents, currency: "USD" as const });

/** Antes de aceptar: sin la dirección exacta del cliente (minimización). */
export function toAvailableDelivery(delivery: Delivery): AvailableDelivery {
  const s = delivery.state;
  return {
    id: s.id,
    merchantName: s.merchantName,
    pickup: point(s.pickup),
    dropoffNeighborhood: s.dropoff.neighborhood,
    distanceMeters: straightLineMeters(s.pickup, s.dropoff.location),
    cashToCollect: money(s.cashToCollect.cents),
    merchantPayout: s.merchantPayout && money(s.merchantPayout.cents),
    openedAt: s.openedAt.toISOString(),
  };
}

export function toActiveDelivery(delivery: Delivery): ActiveDelivery {
  const s = delivery.state;
  if (!s.assignedAt) throw new Error(`La entrega ${s.id} no está asignada`);
  return {
    id: s.id,
    orderId: s.orderId,
    status: s.status,
    merchantName: s.merchantName,
    pickup: point(s.pickup),
    dropoff: {
      location: point(s.dropoff.location),
      reference: s.dropoff.reference,
      street: s.dropoff.street,
      neighborhood: s.dropoff.neighborhood,
    },
    cashToCollect: money(s.cashToCollect.cents),
    merchantPayout: s.merchantPayout && money(s.merchantPayout.cents),
    assignedAt: s.assignedAt.toISOString(),
    pickedUpAt: s.pickedUpAt?.toISOString() ?? null,
  };
}
