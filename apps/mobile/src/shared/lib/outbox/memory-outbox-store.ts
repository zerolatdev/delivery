import type { OutboxEntry, OutboxStore } from "./outbox-store";

/** Para pruebas: se pierde al cerrar la app. */
export class MemoryOutboxStore implements OutboxStore {
  private entries: OutboxEntry[] = [];

  async add(entry: OutboxEntry) {
    this.entries.push(entry);
  }
  async list(accountId: string) {
    return this.entries.filter((e) => e.accountId === accountId);
  }
  async update(id: string, patch: Partial<OutboxEntry>) {
    this.entries = this.entries.map((e) => (e.id === id ? { ...e, ...patch } : e));
  }
  async remove(id: string) {
    this.entries = this.entries.filter((e) => e.id !== id);
  }
}
