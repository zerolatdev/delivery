import { openDatabaseAsync } from "expo-sqlite";
import type { OutboxStore } from "./outbox-store";
import { createSqliteOutboxStore } from "./sqlite-outbox-store";

export const createExpoOutboxStore = (): OutboxStore => createSqliteOutboxStore(() => openDatabaseAsync("outbox.db"));
