import type { FailedEvent, FailedEventsResponse } from "@delivery/shared";
import type { MessageKey } from "@/shared/lib/i18n/es";
import { t } from "@/shared/lib/i18n/t";

const TITLES: Record<string, MessageKey> = {
  "orders.placed": "admin.events.type.placed",
  "orders.accepted": "admin.events.type.accepted",
  "orders.rejected": "admin.events.type.rejected",
  "orders.cancelled": "admin.events.type.cancelled",
  "orders.ready_for_pickup": "admin.events.type.ready",
  "orders.picked_up": "admin.events.type.pickedUp",
  "orders.delivered": "admin.events.type.delivered",
  "orders.delivery_failed": "admin.events.type.deliveryFailed",
  "dispatch.delivery_opened": "admin.events.type.deliveryOpened",
  "dispatch.courier_assigned": "admin.events.type.courierAssigned",
  "dispatch.courier_unassigned": "admin.events.type.courierUnassigned",
  "dispatch.delivery_cancelled": "admin.events.type.deliveryCancelled",
  "identity.account_deleted": "admin.events.type.accountDeleted",
};

/** Un tipo sin traducir se muestra tal cual: mejor eso que ocultarlo. */
export const eventTitle = (type: string): string => (TITLES[type] ? t(TITLES[type]) : type);

/** Id completo: hace falta para buscar el pedido y resolverlo. */
export const eventSubject = ({ aggregateType, aggregateId }: Pick<FailedEvent, "aggregateType" | "aggregateId">): string =>
  aggregateType === "order" ? t("admin.events.order", { id: aggregateId }) : `${aggregateType} ${aggregateId}`;

export function eventsSummary({ failedCount, retryingCount }: Pick<FailedEventsResponse, "failedCount" | "retryingCount">): string {
  if (failedCount + retryingCount === 0) return t("admin.events.empty");
  return t("admin.events.summary", { failed: failedCount, retrying: retryingCount });
}
