import { onlineManager } from "@tanstack/react-query";
import { afterEach, describe, expect, it } from "vitest";
import type { NetworkMonitor, NetworkSnapshot } from "../network/network-monitor";
import { connectOnlineManager } from "./online-manager";

function fakeMonitor() {
  const listeners = new Set<(s: NetworkSnapshot) => void>();
  const monitor: NetworkMonitor = {
    current: async () => ({ connected: true, internetReachable: true }),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  const emit = (snapshot: NetworkSnapshot) => listeners.forEach((l) => l(snapshot));
  return { monitor, emit, listeners };
}

describe("connectOnlineManager", () => {
  let disconnect: (() => void) | undefined;
  afterEach(() => {
    disconnect?.();
    onlineManager.setOnline(true);
  });

  it("sigue el estado de red del NetworkMonitor", () => {
    const { monitor, emit } = fakeMonitor();
    disconnect = connectOnlineManager(monitor);

    emit({ connected: false, internetReachable: false });
    expect(onlineManager.isOnline()).toBe(false);
    emit({ connected: true, internetReachable: false });
    expect(onlineManager.isOnline()).toBe(false);
    // "No se sabe" no se toma como sin internet: mejor intentar.
    emit({ connected: true, internetReachable: null });
    expect(onlineManager.isOnline()).toBe(true);
  });

  it("deja de escuchar al desconectar", () => {
    const { monitor, listeners } = fakeMonitor();
    disconnect = connectOnlineManager(monitor);
    expect(listeners.size).toBe(1);
    disconnect();
    disconnect = undefined;
    expect(listeners.size).toBe(0);
  });
});
