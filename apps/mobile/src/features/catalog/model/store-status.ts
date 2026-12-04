import type { StoreSummaryDto } from "@delivery/shared";
import type { MessageKey } from "@/shared/lib/i18n/es";

export interface LocalizedText {
  readonly key: MessageKey;
  readonly params?: Record<string, string>;
}

// Los comercios están en Ecuador continental (UTC−5 fijo): se muestra su hora, no la del teléfono.
const OFFSET_MS = -5 * 60 * 60_000;
const DAY_MS = 24 * 60 * 60_000;
const WEEKDAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"] as const;

const local = (d: Date) => new Date(d.getTime() + OFFSET_MS);
const dayNumber = (d: Date) => Math.floor(local(d).getTime() / DAY_MS);
const pad = (n: number) => String(n).padStart(2, "0");

/** «Abierto», «Abre a las 18:00», «Abre mañana a las 11:00», «Abre el lunes a las 11:00» o «Cerrado». */
export function storeStatus(store: Pick<StoreSummaryDto, "isOpen" | "nextOpensAt">, now: Date): LocalizedText {
  if (store.isOpen) return { key: "catalog.status.open" };
  if (!store.nextOpensAt) return { key: "catalog.status.closed" };
  const opens = new Date(store.nextOpensAt);
  const l = local(opens);
  const time = `${pad(l.getUTCHours())}:${pad(l.getUTCMinutes())}`;
  const days = dayNumber(opens) - dayNumber(now);
  if (days <= 0) return { key: "catalog.status.opensToday", params: { time } };
  if (days === 1) return { key: "catalog.status.opensTomorrow", params: { time } };
  return { key: "catalog.status.opensOn", params: { time, day: WEEKDAYS[l.getUTCDay()] ?? "" } };
}
