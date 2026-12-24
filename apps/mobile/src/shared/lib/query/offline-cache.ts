import { hashKey, type QueryClient, type QueryKey } from "@tanstack/react-query";
import type { KeyValueStorage } from "../secure-storage/large-secure-store";
import type { AuthSession } from "../session/auth-session";

const STORAGE_KEY = "offline-cache";
/** Subir al cambiar la forma de un dato guardado: lo de la versión anterior se ignora. */
const VERSION = 1;

interface Saved {
  version: number;
  accountId: string;
  entries: [QueryKey, unknown][];
}

export interface OfflineCacheDeps {
  queryClient: QueryClient;
  /** Cifrado: puede llevar la dirección de un cliente. */
  storage: KeyValueStorage;
  session: Pick<AuthSession, "currentAccountId" | "onChange">;
  /** Consultas mínimas para seguir trabajando si la app se reabre sin señal. */
  keys: readonly QueryKey[];
}

/** Guarda unas pocas consultas en el teléfono. Los datos siguen siendo del servidor: al volver la red se refrescan. */
export function createOfflineCache({ queryClient, storage, session, keys }: OfflineCacheDeps) {
  const watched = new Set(keys.map((key) => hashKey(key)));
  let lastSaved: string | null = null;
  // Escrituras en orden: un guardado viejo no pisa a uno nuevo ni al borrado.
  let queue = Promise.resolve();
  // Sin poder guardar, la app funciona igual; solo no podrá reabrirse sin señal.
  const enqueue = (work: () => Promise<void>) => (queue = queue.then(work).catch(() => undefined));

  async function save(): Promise<void> {
    const accountId = await session.currentAccountId();
    if (!accountId) return;
    const entries = keys.map((key): [QueryKey, unknown] => [key, queryClient.getQueryData(key)]).filter(([, data]) => data !== undefined);
    const value = JSON.stringify({ version: VERSION, accountId, entries } satisfies Saved);
    if (value === lastSaved) return;
    await storage.setItem(STORAGE_KEY, value);
    lastSaved = value;
  }

  async function clear(): Promise<void> {
    lastSaved = null;
    await storage.removeItem(STORAGE_KEY);
  }

  return {
    /** Llamar antes de mostrar la app. Nunca falla: sin datos guardados se abre como siempre. */
    async restore(): Promise<void> {
      try {
        const raw = await storage.getItem(STORAGE_KEY);
        if (!raw) return;
        const saved = JSON.parse(raw) as Saved;
        if (saved.version !== VERSION || saved.accountId !== (await session.currentAccountId())) return;
        // updatedAt 0: vencido, se vuelve a pedir en cuanto se use.
        for (const [key, data] of saved.entries) if (watched.has(hashKey(key))) queryClient.setQueryData(key, data, { updatedAt: 0 });
      } catch {
        // Guardado a medias o ilegible: se ignora y el próximo guardado lo reemplaza.
      }
    },
    /** Empieza a guardar los cambios; devuelve cómo dejar de hacerlo. */
    connect(): () => void {
      const stopCache = queryClient.getQueryCache().subscribe((event) => {
        if (event.type === "updated" && event.action.type === "success" && watched.has(event.query.queryHash)) void enqueue(save);
      });
      const stopSession = session.onChange((state) => {
        if (state === "signed_out") void enqueue(clear);
      });
      return () => {
        stopCache();
        stopSession();
      };
    },
    /** Espera las escrituras pendientes (pruebas). */
    settled: () => queue,
  };
}
