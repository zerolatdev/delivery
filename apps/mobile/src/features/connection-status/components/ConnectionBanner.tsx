import type { MessageKey } from "@/shared/lib/i18n/es";
import { t } from "@/shared/lib/i18n/t";
import { Banner, type BannerProps } from "@/shared/ui";
import { useConnectionStatus } from "../api/use-connection-status";
import type { ConnectionStatus } from "../model/connection-status";

const BANNERS: Partial<Record<ConnectionStatus, { message: MessageKey; tone: BannerProps["tone"] }>> = {
  offline: { message: "connection.offline", tone: "neutral" },
  unreachable: { message: "connection.unreachable", tone: "warning" },
  degraded: { message: "connection.degraded", tone: "warning" },
};

export function ConnectionBanner() {
  const banner = BANNERS[useConnectionStatus()];
  return banner ? <Banner message={t(banner.message)} tone={banner.tone} /> : null;
}
