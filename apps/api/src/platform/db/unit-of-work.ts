import { AsyncLocalStorage } from "node:async_hooks";
import type { Result } from "../../shared-kernel/index.js";
import type { Db } from "./client.js";

/** Puerto de los casos de uso: todo lo que corre dentro de `run` es una sola transacción. */
export interface UnitOfWork {
  /** Commit si `work` devuelve ok; rollback si devuelve err o lanza. Anidado = savepoint. */
  run<T, E>(work: () => Promise<Result<T, E>>): Promise<Result<T, E>>;
}

export const UNIT_OF_WORK = Symbol("UNIT_OF_WORK");

const currentTx = new AsyncLocalStorage<Db>();

/** Lo usan SOLO los adaptadores de persistencia: la transacción activa o la conexión base. */
export class DbExecutor {
  constructor(private readonly db: Db) {}

  get(): Db {
    return currentTx.getStore() ?? this.db;
  }

  /** Para escrituras que no tienen sentido fuera de una transacción (consentimientos, outbox). */
  requireTx(): Db {
    const tx = currentTx.getStore();
    if (!tx) throw new Error("Se requiere una transacción activa (UnitOfWork.run)");
    return tx;
  }
}

/** Lleva el err afuera de la transacción después del rollback. */
class Rollback<E> extends Error {
  constructor(readonly result: Result<never, E>) {
    super("rollback");
  }
}

export class DrizzleUnitOfWork implements UnitOfWork {
  constructor(private readonly db: Db) {}

  async run<T, E>(work: () => Promise<Result<T, E>>): Promise<Result<T, E>> {
    const base = currentTx.getStore() ?? this.db;
    try {
      return await base.transaction((tx) =>
        currentTx.run(tx as unknown as Db, async () => {
          const result = await work();
          if (!result.ok) throw new Rollback(result);
          return result;
        }),
      );
    } catch (error) {
      if (error instanceof Rollback) return (error as Rollback<E>).result;
      throw error;
    }
  }
}
