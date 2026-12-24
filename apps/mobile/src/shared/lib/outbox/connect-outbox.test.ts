import { expect, it, vi } from "vitest";
import type { NetworkSnapshot } from "../network/network-monitor";
import { FakeAuthSession } from "../session/fake-auth-session";
import { connectOutbox } from "./connect-outbox";

it("reintenta ya al volver la señal, al abrir la app y al entrar; deja de hacerlo al desconectar", async () => {
  const flush = vi.fn().mockResolvedValue(undefined);
  const session = new FakeAuthSession();
  let network: ((s: NetworkSnapshot) => void) | null = null;
  let foreground: (() => void) | null = null;
  const disconnect = connectOutbox(
    { flush },
    {
      session,
      network: { current: async () => ({ connected: true, internetReachable: true }), subscribe: (l) => ((network = l), () => (network = null)) },
      onForeground: (l) => ((foreground = l), () => (foreground = null)),
    },
  );
  const emit = (s: NetworkSnapshot) => network?.(s);
  flush.mockClear(); // la sesión avisa su estado al suscribirse

  emit({ connected: false, internetReachable: false });
  expect(flush).not.toHaveBeenCalled();
  emit({ connected: true, internetReachable: null });
  expect(flush).toHaveBeenLastCalledWith({ ignoreBackoff: true });
  (foreground as (() => void) | null)?.();
  await session.signIn();
  expect(flush).toHaveBeenCalledTimes(3);

  disconnect();
  await session.signOut();
  expect([network, foreground]).toEqual([null, null]);
  expect(flush).toHaveBeenCalledTimes(3);
});
