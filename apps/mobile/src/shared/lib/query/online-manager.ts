import { onlineManager } from "@tanstack/react-query";
import type { NetworkMonitor } from "../network/network-monitor";

/**
 * TanStack Query pausa las consultas sin red y las reanuda al volver. En React Native no hay
 * eventos `online`/`offline` del navegador: se le conecta nuestro NetworkMonitor.
 * Devuelve la función para desconectarlo.
 */
export function connectOnlineManager(network: NetworkMonitor): () => void {
  onlineManager.setEventListener((setOnline) =>
    network.subscribe((s) => setOnline(s.connected && s.internetReachable !== false)),
  );
  return () => onlineManager.setEventListener(() => undefined);
}
