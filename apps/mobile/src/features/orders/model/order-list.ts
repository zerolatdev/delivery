import type { OrderStatus, OrderSummaryDto } from "@delivery/shared";
import type { StatusTone } from "@/shared/ui";

const CLOSED: ReadonlySet<OrderStatus> = new Set(["DELIVERED", "DELIVERY_FAILED", "REJECTED", "CANCELLED"]);
export const isClosed = (status: OrderStatus) => CLOSED.has(status);

/** «En curso» arriba y «Anteriores» abajo, conservando el orden del API (más recientes primero). */
export function splitOrders(orders: readonly OrderSummaryDto[]) {
  return { active: orders.filter((o) => !isClosed(o.status)), past: orders.filter((o) => isClosed(o.status)) };
}

export function statusTone(status: OrderStatus): StatusTone {
  if (status === "DELIVERED") return "success";
  if (status === "REJECTED" || status === "CANCELLED" || status === "DELIVERY_FAILED") return "danger";
  return "brand";
}

const DAYS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** «Mar 24 nov» en la hora local del teléfono. */
export function shortDate(iso: string): string {
  const d = new Date(iso);
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}
