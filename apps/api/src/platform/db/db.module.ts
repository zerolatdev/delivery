import { Global, Inject, Module, type OnApplicationShutdown } from "@nestjs/common";
import { ENV } from "../config/config.module.js";
import type { Env } from "../config/env.js";
import { createDbClient, type Db } from "./client.js";
import { DbExecutor, DrizzleUnitOfWork, UNIT_OF_WORK } from "./unit-of-work.js";

export const DB = Symbol("DB");
const DB_CLIENT = Symbol("DB_CLIENT");

type DbClient = ReturnType<typeof createDbClient>;

@Global()
@Module({
  providers: [
    { provide: DB_CLIENT, inject: [ENV], useFactory: (env: Env) => createDbClient(env.DATABASE_URL) },
    { provide: DB, inject: [DB_CLIENT], useFactory: (client: DbClient) => client.db },
    { provide: UNIT_OF_WORK, inject: [DB], useFactory: (db: Db) => new DrizzleUnitOfWork(db) },
    { provide: DbExecutor, inject: [DB], useFactory: (db: Db) => new DbExecutor(db) },
  ],
  exports: [DB, UNIT_OF_WORK, DbExecutor],
})
export class DbModule implements OnApplicationShutdown {
  constructor(@Inject(DB_CLIENT) private readonly client: DbClient) {}

  async onApplicationShutdown(): Promise<void> {
    await this.client.close();
  }
}
