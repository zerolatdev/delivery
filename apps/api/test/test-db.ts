import { PGlite } from "@electric-sql/pglite";
import { postgis } from "@electric-sql/pglite-postgis";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { drizzle } from "drizzle-orm/pglite";
import { createDbClient, type Db } from "../src/platform/db/client.js";
import { runMigrations } from "../src/platform/db/migrate.js";

export async function createTestDb(): Promise<{ db: Db; close(): Promise<void> }> {
  const client = await PGlite.create({ extensions: { postgis } });
  const db = drizzle({ client });
  await runMigrations(db);
  return { db, close: () => client.close() };
}

/**
 * La misma base, pero a través de postgres.js (el driver de producción). Más lenta: solo para lo que
 * depende del driver, p. ej. cómo serializa los parámetros (PGlite acepta un `Date` crudo; postgres.js no).
 */
export async function createDriverTestDb(): Promise<{ db: Db; close(): Promise<void> }> {
  const pglite = await PGlite.create({ extensions: { postgis } });
  await runMigrations(drizzle({ client: pglite }));
  const server = new PGLiteSocketServer({ db: pglite, host: "127.0.0.1", port: 0 });
  await server.start();
  const client = createDbClient(`postgresql://postgres@${server.getServerConn()}/postgres`);
  return {
    db: client.db,
    close: async () => {
      await client.close();
      await server.stop();
      await pglite.close();
    },
  };
}
