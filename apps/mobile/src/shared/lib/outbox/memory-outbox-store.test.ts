import { MemoryOutboxStore } from "./memory-outbox-store";
import { outboxStoreContract } from "./outbox-store.contract";

outboxStoreContract("memoria", async () => new MemoryOutboxStore());
