import { Injectable } from "@nestjs/common";
import type { RegisterPushDeviceRequest } from "@delivery/shared";
import { and, asc, eq, sql } from "drizzle-orm";
import { DbExecutor } from "../../platform/db/index.js";
import type { PersonalDataSource } from "../../platform/privacy/index.js";
import type { AccountId } from "../../shared-kernel/index.js";
import { pushDevices } from "./schema.js";

@Injectable()
export class PushDevicesService implements PersonalDataSource {
  readonly section = "pushDevices";

  constructor(private readonly executor: DbExecutor) {}

  /** Idempotente por token; si el token era de otra cuenta, pasa a esta. */
  async register(accountId: AccountId, device: RegisterPushDeviceRequest): Promise<void> {
    await this.executor
      .get()
      .insert(pushDevices)
      .values({ token: device.token, accountId, platform: device.platform })
      .onConflictDoUpdate({
        target: pushDevices.token,
        set: { accountId, platform: device.platform, lastSeenAt: sql`now()` },
      });
  }

  /** Al cerrar sesión. Solo borra tokens propios; borrar uno inexistente no es error. */
  async unregister(accountId: AccountId, token: string): Promise<void> {
    await this.executor
      .get()
      .delete(pushDevices)
      .where(and(eq(pushDevices.token, token), eq(pushDevices.accountId, accountId)));
  }

  /** Corre dentro de la transacción del relay (marca del inbox). */
  async deleteAllOf(accountId: AccountId): Promise<void> {
    await this.executor.requireTx().delete(pushDevices).where(eq(pushDevices.accountId, accountId));
  }

  async exportFor(accountId: AccountId): Promise<unknown> {
    return this.executor
      .get()
      .select({ token: pushDevices.token, platform: pushDevices.platform, createdAt: pushDevices.createdAt, lastSeenAt: pushDevices.lastSeenAt })
      .from(pushDevices)
      .where(eq(pushDevices.accountId, accountId))
      .orderBy(asc(pushDevices.createdAt));
  }
}
