import { Global, Module } from "@nestjs/common";
import { DbExecutor } from "../db/index.js";
import { DrizzleOutboxWriter, OUTBOX_WRITER } from "./outbox-writer.js";

@Global()
@Module({
  providers: [{ provide: OUTBOX_WRITER, inject: [DbExecutor], useFactory: (executor: DbExecutor) => new DrizzleOutboxWriter(executor) }],
  exports: [OUTBOX_WRITER],
})
export class OutboxModule {}
