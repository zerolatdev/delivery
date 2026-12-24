import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/shared/api-client/errors";
import { MemoryOutboxStore } from "./memory-outbox-store";
import { createOutbox, type Outbox } from "./outbox";

const offline = () => new ApiError("network", null, "x");
const rejected = (code: string, status = 409) => new ApiError("http", status, "x", { code });

let store: MemoryOutboxStore;
let now: number;
let account: string | null;
let ids: number;
let timers: { run: () => void; ms: number }[];
const send = vi.fn<(payload: unknown, key: string, subjectId: string) => Promise<void>>();
let outbox: Outbox;

const create = () =>
  createOutbox({
    store,
    handlers: [{ kind: "pickup", send }, { kind: "deliver", send }],
    accountId: async () => account,
    newId: () => `id${++ids}`,
    now: () => now,
    random: () => 0.5,
    setTimer: (run, ms) => {
      const timer = { run, ms };
      timers.push(timer);
      return () => (timers = timers.filter((t) => t !== timer));
    },
  });
const sent = () => send.mock.calls.map(([, key]) => key);

beforeEach(() => {
  store = new MemoryOutboxStore();
  now = 1_000;
  account = "a1";
  ids = 0;
  timers = [];
  send.mockReset().mockResolvedValue();
  outbox = create();
});

describe("outbox", () => {
  it("envía al encolar, con la clave de la acción, y la borra", async () => {
    await outbox.enqueue("pickup", "d1", { a: 1 });
    await outbox.flush();
    expect(send.mock.calls).toEqual([[{ a: 1 }, "id1", "d1"]]);
    expect(outbox.snapshot()).toEqual([]);
    expect(await store.list("a1")).toEqual([]);
  });

  it("sin señal la conserva, reintenta sola con espera y reutiliza la clave", async () => {
    send.mockRejectedValueOnce(offline());
    await outbox.enqueue("pickup", "d1", {});
    await outbox.flush();
    expect(outbox.snapshot()).toMatchObject([{ id: "id1", state: "pending", attempts: 1 }]);
    expect(timers).toHaveLength(1);

    now += timers[0]!.ms;
    timers[0]!.run();
    await outbox.flush();
    expect(sent()).toEqual(["id1", "id1"]);
    expect(outbox.snapshot()).toEqual([]);
  });

  it("respeta la espera, salvo que vuelva la señal", async () => {
    send.mockRejectedValueOnce(offline());
    await outbox.enqueue("pickup", "d1", {});
    await outbox.flush();
    await outbox.flush();
    expect(send).toHaveBeenCalledTimes(1);
    await outbox.flush({ ignoreBackoff: true });
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("una acción atascada frena las siguientes de la misma entrega, no las de otras", async () => {
    send.mockImplementation(async (_p, key) => {
      if (key === "id1") throw offline();
    });
    await outbox.enqueue("pickup", "d1", {});
    await outbox.enqueue("deliver", "d1", {});
    await outbox.enqueue("pickup", "d2", {});
    await outbox.flush();
    expect(sent()).not.toContain("id2");
    expect(outbox.snapshot().map((e) => e.id)).toEqual(["id1", "id2"]);
  });

  it("un rechazo definitivo no se descarta en silencio: espera a la persona y frena lo que sigue", async () => {
    send.mockRejectedValueOnce(rejected("NOT_READY"));
    await outbox.enqueue("pickup", "d1", {});
    await outbox.enqueue("deliver", "d1", {});
    await outbox.flush({ ignoreBackoff: true });
    expect(outbox.snapshot()).toMatchObject([{ id: "id1", state: "needs_attention", lastError: "NOT_READY" }, { id: "id2", state: "pending" }]);
    expect(send).toHaveBeenCalledTimes(1);

    await outbox.retry("id1");
    await outbox.flush();
    expect(sent()).toEqual(["id1", "id1", "id2"]);
    expect(outbox.snapshot()).toEqual([]);
  });

  it("descartar quita esa acción y todo lo que dependía de ella", async () => {
    send.mockRejectedValueOnce(rejected("NOT_READY"));
    await outbox.enqueue("pickup", "d1", {});
    await outbox.enqueue("deliver", "d1", {});
    await outbox.flush();
    await outbox.discard("id1");
    await outbox.flush();
    expect(outbox.snapshot()).toEqual([]);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("sesión vencida o edición concurrente: se reintenta, no es un rechazo", async () => {
    for (const error of [rejected("X", 401), rejected("CONCURRENT_MODIFICATION")]) {
      send.mockRejectedValueOnce(error);
      await outbox.enqueue("pickup", "d1", {});
      await outbox.flush();
      expect(outbox.snapshot()).toMatchObject([{ state: "pending" }]);
      await outbox.flush({ ignoreBackoff: true });
      expect(outbox.snapshot()).toEqual([]);
    }
  });

  it("si el servidor la aplicó pero la respuesta no se entiende, no se repite", async () => {
    send.mockRejectedValueOnce(new ApiError("contract", 200, "x"));
    await outbox.enqueue("pickup", "d1", {});
    await outbox.flush({ ignoreBackoff: true });
    expect(outbox.snapshot()).toEqual([]);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("al reabrir la app envía lo pendiente; otra cuenta ni lo ve ni lo envía", async () => {
    send.mockRejectedValueOnce(offline());
    await outbox.enqueue("pickup", "d1", {});
    await outbox.flush();

    outbox = create();
    account = "a2";
    await outbox.flush({ ignoreBackoff: true });
    expect(outbox.snapshot()).toEqual([]);
    expect(send).toHaveBeenCalledTimes(1);

    account = "a1";
    await outbox.flush({ ignoreBackoff: true });
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("flush simultáneos no envían dos veces", async () => {
    await outbox.enqueue("pickup", "d1", {});
    await Promise.all([outbox.flush(), outbox.flush({ ignoreBackoff: true }), outbox.flush()]);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("avisa cada cambio a los suscriptores hasta que se dan de baja", async () => {
    const seen: number[] = [];
    const stop = outbox.subscribe(() => seen.push(outbox.snapshot().length));
    await outbox.enqueue("pickup", "d1", {});
    await outbox.flush();
    expect([seen[0], seen.at(-1)]).toEqual([1, 0]);
    stop();
    const before = seen.length;
    await outbox.enqueue("pickup", "d1", {});
    expect(seen).toHaveLength(before);
  });

  it("si el teléfono no puede borrar lo enviado, no lo reenvía ni reintenta sin pausa", async () => {
    const remove = vi.spyOn(store, "remove").mockRejectedValue(new Error("disco lleno"));
    await outbox.enqueue("pickup", "d1", {});
    await outbox.flush().catch(() => undefined);
    expect(timers.at(-1)!.ms).toBeGreaterThanOrEqual(30_000);

    remove.mockRestore();
    await outbox.flush({ ignoreBackoff: true });
    expect(send).toHaveBeenCalledTimes(1);
    expect(outbox.snapshot()).toEqual([]);
  });

  it("si la acción quedó guardada, un fallo al releer no la da por perdida", async () => {
    vi.spyOn(store, "list").mockRejectedValueOnce(new Error("ocupada"));
    await expect(outbox.enqueue("pickup", "d1", {})).resolves.toBeUndefined();
    await outbox.flush();
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("sin sesión o con un kind desconocido no se encola nada", async () => {
    await expect(outbox.enqueue("otro", "d1", {})).rejects.toThrow();
    account = null;
    await expect(outbox.enqueue("pickup", "d1", {})).rejects.toThrow();
  });
});
