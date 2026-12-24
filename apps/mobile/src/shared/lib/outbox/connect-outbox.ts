import type { NetworkMonitor } from "../network/network-monitor";
import type { AuthSession } from "../session/auth-session";
import type { Outbox } from "./outbox";

export interface OutboxTriggers {
  network: NetworkMonitor;
  session: AuthSession;
  /** Avisa cada vez que la app vuelve a primer plano; devuelve cómo dejar de escuchar. */
  onForeground: (listener: () => void) => () => void;
}

/**
 * Cuándo vale la pena enviar sin esperar el próximo reintento: volvió la señal, se abrió la app o
 * cambió la sesión (al salir, el envío solo vacía la vista de pendientes). Devuelve cómo desconectar.
 */
export function connectOutbox(outbox: Pick<Outbox, "flush">, { network, session, onForeground }: OutboxTriggers): () => void {
  // Un fallo del almacenamiento no debe tumbar la app: la acción sigue guardada para el próximo aviso.
  const flush = () => void outbox.flush({ ignoreBackoff: true }).catch(() => undefined);
  const disconnect = [
    network.subscribe((s) => {
      if (s.connected && s.internetReachable !== false) flush();
    }),
    session.onChange(flush),
    onForeground(flush),
  ];
  return () => disconnect.forEach((stop) => stop());
}
