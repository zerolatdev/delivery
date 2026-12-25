import type { MerchantInboxStatus, OrderSummaryDto } from "@delivery/shared";

export type InboxGroups = Record<MerchantInboxStatus, OrderSummaryDto[]>;

/** Reparte la bandeja en pestañas, sin cambiar el orden que envía el API. */
export function groupInbox(orders: readonly OrderSummaryDto[]): InboxGroups {
  const withStatus = (status: MerchantInboxStatus) => orders.filter((o) => o.status === status);
  return { PLACED: withStatus("PLACED"), ACCEPTED: withStatus("ACCEPTED"), READY_FOR_PICKUP: withStatus("READY_FOR_PICKUP") };
}
