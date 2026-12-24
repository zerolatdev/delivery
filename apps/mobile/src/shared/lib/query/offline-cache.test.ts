import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeAuthSession } from "../session/fake-auth-session";
import { createOfflineCache } from "./offline-cache";

const KEYS = [["me"], ["courier", "delivery"]] as const;
let stored: Map<string, string>;
let session: FakeAuthSession;

const storage = {
  getItem: async (k: string) => stored.get(k) ?? null,
  setItem: async (k: string, v: string) => void stored.set(k, v),
  removeItem: async (k: string) => void stored.delete(k),
};
/** Abre la app: caché nueva sobre lo que quedó en el teléfono. */
function open() {
  const queryClient = new QueryClient();
  const cache = createOfflineCache({ queryClient, storage, session, keys: KEYS });
  return { queryClient, cache };
}

beforeEach(async () => {
  stored = new Map();
  session = new FakeAuthSession();
  await session.signIn();
});

describe("createOfflineCache", () => {
  it("al reabrir recupera lo guardado como dato vencido, para refrescarlo apenas haya red", async () => {
    const first = open();
    first.cache.connect();
    first.queryClient.setQueryData(["me"], { name: "Luis" });
    first.queryClient.setQueryData(["courier", "delivery"], { id: "d1" });
    await first.cache.settled();

    const second = open();
    await second.cache.restore();
    expect(second.queryClient.getQueryData(["me"])).toEqual({ name: "Luis" });
    expect(second.queryClient.getQueryData(["courier", "delivery"])).toEqual({ id: "d1" });
    expect(second.queryClient.getQueryState(["me"])?.dataUpdatedAt).toBe(0);
  });

  it("solo guarda las consultas elegidas y solo cuando cambian", async () => {
    const setItem = vi.spyOn(storage, "setItem");
    const { queryClient, cache } = open();
    cache.connect();
    queryClient.setQueryData(["catalog"], { secreto: true });
    queryClient.setQueryData(["me"], { name: "Luis" });
    queryClient.setQueryData(["me"], { name: "Luis" });
    await cache.settled();
    expect(setItem).toHaveBeenCalledTimes(1);
    expect([...stored.values()].join()).not.toContain("secreto");
    setItem.mockRestore();
  });

  it("terminar la entrega borra la dirección del cliente del teléfono", async () => {
    const { queryClient, cache } = open();
    cache.connect();
    queryClient.setQueryData(["courier", "delivery"], { address: "Casa verde" });
    queryClient.setQueryData(["courier", "delivery"], { address: null });
    await cache.settled();
    expect([...stored.values()].join()).not.toContain("Casa verde");
  });

  it("al cerrar sesión no queda nada, ni con un guardado en curso", async () => {
    const { queryClient, cache } = open();
    cache.connect();
    queryClient.setQueryData(["me"], { name: "Luis" });
    await session.signOut();
    await cache.settled();
    expect(stored.size).toBe(0);
  });

  it("otra cuenta no recibe los datos de la anterior", async () => {
    const first = open();
    first.cache.connect();
    first.queryClient.setQueryData(["me"], { name: "Luis" });
    await first.cache.settled();
    session.accountId = "a2";
    const second = open();
    await second.cache.restore();
    expect(second.queryClient.getQueryData(["me"])).toBeUndefined();
  });

  it("un guardado dañado no impide abrir la app", async () => {
    stored.set("offline-cache", "{roto");
    const { queryClient, cache } = open();
    await expect(cache.restore()).resolves.toBeUndefined();
    expect(queryClient.getQueryData(["me"])).toBeUndefined();
  });
});
