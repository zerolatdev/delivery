import { describe, expect, it } from "vitest";
import type { OutboxEntry, OutboxStore } from "./outbox-store";

const entry = (id: string, over: Partial<OutboxEntry> = {}): OutboxEntry => ({
  id,
  accountId: "a1",
  kind: "k",
  subjectId: "s1",
  payload: { cents: 1125, nested: { note: "ñ" } },
  createdAt: 1000,
  attempts: 0,
  nextAttemptAt: 0,
  state: "pending",
  lastError: null,
  ...over,
});

/** Lo que debe cumplir toda implementación de OutboxStore. */
export function outboxStoreContract(name: string, create: () => Promise<OutboxStore>) {
  describe(`OutboxStore: ${name}`, () => {
    it("devuelve lo guardado, en orden de llegada aunque el reloj del teléfono retroceda", async () => {
      const store = await create();
      await store.add(entry("z", { createdAt: 2000 }));
      await store.add(entry("a", { createdAt: 1000 }));
      expect(await store.list("a1")).toEqual([entry("z", { createdAt: 2000 }), entry("a")]);
    });

    it("cada cuenta ve solo lo suyo", async () => {
      const store = await create();
      await store.add(entry("x"));
      await store.add(entry("y", { accountId: "a2" }));
      expect((await store.list("a2")).map((e) => e.id)).toEqual(["y"]);
    });

    it("actualiza solo los campos del parche, incluso a null", async () => {
      const store = await create();
      await store.add(entry("x"));
      await store.update("x", { state: "needs_attention", lastError: "CODE" });
      await store.update("x", { attempts: 2, nextAttemptAt: 5 });
      expect(await store.list("a1")).toEqual([entry("x", { state: "needs_attention", lastError: "CODE", attempts: 2, nextAttemptAt: 5 })]);
      await store.update("x", { lastError: null });
      expect((await store.list("a1"))[0]?.lastError).toBeNull();
    });

    it("borrar o actualizar algo que ya no está no falla", async () => {
      const store = await create();
      await store.add(entry("x"));
      await store.remove("x");
      await store.remove("x");
      await store.update("x", { attempts: 1 });
      expect(await store.list("a1")).toEqual([]);
    });
  });
}
