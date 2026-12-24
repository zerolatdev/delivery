import { ApiError, problemCode } from "@/shared/api-client/errors";
import { backoffMs } from "@/shared/api-client/retry";
import type { OutboxEntry, OutboxStore } from "./outbox-store";

/** Cómo se envía cada tipo de acción. Lanza ApiError si falla. */
export interface OutboxHandler {
  readonly kind: string;
  send(payload: unknown, idempotencyKey: string, subjectId: string): Promise<void>;
}

export interface OutboxDeps {
  store: OutboxStore;
  handlers: readonly OutboxHandler[];
  /** Cuenta con sesión, o null. */
  accountId: () => Promise<string | null>;
  newId: () => string;
  now?: () => number;
  random?: () => number;
  /** Programa un reintento; devuelve cómo cancelarlo. */
  setTimer?: (run: () => void, ms: number) => () => void;
}

/**
 * Cola de hechos ya ocurridos (retiré, entregué, no pude): se guardan en el teléfono y llegan al
 * servidor aunque no haya señal o se cierre la app. No es para acciones que dependen de que algo
 * siga disponible (pedir, aceptar una entrega).
 */
export interface Outbox {
  /** Resuelve cuando la acción quedó guardada; el envío sigue solo. */
  enqueue(kind: string, subjectId: string, payload: unknown): Promise<void>;
  /** `ignoreBackoff`: algo cambió (volvió la señal, se reabrió la app) y vale la pena probar ya. */
  flush(options?: { ignoreBackoff?: boolean }): Promise<void>;
  /** Reenvía una acción que el servidor rechazó. */
  retry(id: string): Promise<void>;
  /** Quita una acción rechazada y las posteriores del mismo sujeto, que dependían de ella. */
  discard(id: string): Promise<void>;
  /** Acciones sin enviar de la cuenta actual. La referencia solo cambia si cambia el contenido. */
  snapshot(): readonly OutboxEntry[];
  subscribe(listener: () => void): () => void;
}

/** Si falla el almacenamiento no se puede anotar la espera: esta pausa evita un ciclo de envíos. */
const STORAGE_RETRY_MS = 30_000;

type Outcome = "sent" | "retry" | "rejected";

function outcomeOf(error: unknown): Outcome {
  // Sin respuesta clasificable (p. ej. se cortó a mitad del cuerpo): se vuelve a intentar con la misma clave.
  if (!(error instanceof ApiError)) return "retry";
  // El servidor la aplicó (2xx) aunque la respuesta no se entienda.
  if (error.kind === "contract") return "sent";
  // 401: la sesión venció; se envía cuando la persona vuelva a entrar.
  if (error.transient || error.status === 401 || problemCode(error) === "CONCURRENT_MODIFICATION") return "retry";
  return "rejected";
}

export function createOutbox(deps: OutboxDeps): Outbox {
  const { store, accountId, newId, now = Date.now, random = Math.random } = deps;
  const setTimer =
    deps.setTimer ??
    ((run, ms) => {
      const id = setTimeout(run, ms);
      return () => clearTimeout(id);
    });
  const handlers = new Map(deps.handlers.map((h) => [h.kind, h]));
  const listeners = new Set<() => void>();
  /** Enviadas que no se pudieron borrar: solo falta borrarlas. */
  const sent = new Set<string>();
  let entries: readonly OutboxEntry[] = [];
  let running: Promise<void> | null = null;
  let again: { ignoreBackoff: boolean } | null = null;
  let cancelTimer = () => {};

  async function refresh(): Promise<void> {
    const account = await accountId();
    const next = account ? await store.list(account) : [];
    if (next.length === 0 && entries.length === 0) return;
    entries = next;
    for (const listener of listeners) listener();
  }

  async function sendOne(entry: OutboxEntry): Promise<boolean> {
    let outcome: Outcome = "sent";
    let failure: unknown = null;
    try {
      const handler = handlers.get(entry.kind);
      if (!handler) throw new Error(`Sin handler para ${entry.kind}`);
      if (!sent.has(entry.id)) await handler.send(entry.payload, entry.id, entry.subjectId);
    } catch (error) {
      failure = error;
      outcome = outcomeOf(error);
    }
    if (outcome === "sent") {
      sent.add(entry.id);
      await store.remove(entry.id);
      sent.delete(entry.id);
    } else if (outcome === "rejected") await store.update(entry.id, { state: "needs_attention", lastError: problemCode(failure) });
    else await store.update(entry.id, { attempts: entry.attempts + 1, nextAttemptAt: now() + backoffMs(entry.attempts, random) });
    await refresh();
    return outcome === "sent";
  }

  async function pass(ignoreBackoff: boolean): Promise<void> {
    await refresh();
    const blocked = new Set<string>();
    for (const entry of entries) {
      if (blocked.has(entry.subjectId)) continue;
      const due = entry.state === "pending" && (ignoreBackoff || entry.nextAttemptAt <= now());
      // La sesión pudo cambiar durante el envío anterior.
      const delivered = due && (await accountId()) === entry.accountId && (await sendOne(entry));
      if (!delivered) blocked.add(entry.subjectId);
    }
  }

  function scheduleNext(minDelayMs: number): void {
    cancelTimer();
    const waiting = entries.filter((e, i) => e.state === "pending" && entries.findIndex((x) => x.subjectId === e.subjectId) === i);
    if (waiting.length === 0) return;
    const at = Math.min(...waiting.map((e) => e.nextAttemptAt));
    cancelTimer = setTimer(() => kick(), Math.max(minDelayMs, at - now()));
  }

  async function run(ignoreBackoff: boolean): Promise<void> {
    let minDelayMs = STORAGE_RETRY_MS;
    try {
      await pass(ignoreBackoff);
      while (again) {
        const next = again;
        again = null;
        await pass(next.ignoreBackoff);
      }
      minDelayMs = 0;
    } finally {
      running = null;
      again = null;
      scheduleNext(minDelayMs);
    }
  }

  function flush({ ignoreBackoff = false } = {}): Promise<void> {
    // Un solo envío a la vez; lo que llegue mientras tanto se revisa en otra pasada.
    if (running) again = { ignoreBackoff: ignoreBackoff || (again?.ignoreBackoff ?? false) };
    else running = run(ignoreBackoff);
    return running;
  }

  /** Sin esperar: si falla el almacenamiento, la acción sigue guardada para el próximo disparo. */
  function kick(): void {
    flush().catch(() => undefined);
  }

  return {
    async enqueue(kind, subjectId, payload) {
      if (!handlers.has(kind)) throw new Error(`Sin handler para ${kind}`);
      const account = await accountId();
      if (!account) throw new Error("Sin sesión no se puede guardar la acción");
      await store.add({
        id: newId(),
        accountId: account,
        kind,
        subjectId,
        payload,
        createdAt: now(),
        attempts: 0,
        nextAttemptAt: 0,
        state: "pending",
        lastError: null,
      });
      // Ya quedó guardada: si falla la relectura, no es un error para quien la registró.
      await refresh().catch(() => undefined);
      kick();
    },
    flush,
    async retry(id) {
      await store.update(id, { state: "pending", nextAttemptAt: 0, lastError: null });
      await refresh();
      kick();
    },
    async discard(id) {
      const index = entries.findIndex((e) => e.id === id && e.state === "needs_attention");
      const target = entries[index];
      if (!target) return;
      for (const e of entries.slice(index)) if (e.subjectId === target.subjectId) await store.remove(e.id);
      await refresh();
    },
    snapshot: () => entries,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
