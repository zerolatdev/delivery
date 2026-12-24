import { useSyncExternalStore } from "react";
import { useAppServices } from "../services";
import type { OutboxEntry } from "./outbox-store";

/** Acciones de la cuenta que aún no llegan al servidor. */
export function useOutboxEntries(): readonly OutboxEntry[] {
  const { outbox } = useAppServices();
  return useSyncExternalStore(outbox.subscribe, outbox.snapshot);
}
