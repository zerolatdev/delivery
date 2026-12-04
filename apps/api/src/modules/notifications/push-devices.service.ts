import { Injectable } from "@nestjs/common";
import type { RegisterPushDeviceRequest } from "@delivery/shared";
import { and, asc, eq, or, sql } from "drizzle-orm";
import { DbExecutor } from "../../platform/db/index.js";
import type { PersonalDataSource } from "../../platform/privacy/index.js";
import { type AccountId, type DomainError, domainError, err, ok, type Result } from "../../shared-kernel/index.js";
import { pushDevices } from "./schema.js";

@Injectable()
export class PushDevicesService implements PersonalDataSource {
  readonly section = "pushDevices";

  constructor(private readonly executor: DbExecutor) {}

  /**
   * Idempotente por token. Un token ya registrado solo se actualiza si es de la misma cuenta
   * (p. ej. reinstalación con el mismo token de APNs) o trae el mismo installationId (otra cuenta
   * inició sesión en ese teléfono). Si no, alguien que conoce el token intenta quedárselo: conflicto.
   */
  async register(accountId: AccountId, device: RegisterPushDeviceRequest): Promise<Result<void, DomainError>> {
    const saved = await this.executor
      .get()
      .insert(pushDevices)
      .values({ token: device.token, accountId, installationId: device.installationId, platform: device.platform })
      .onConflictDoUpdate({
        target: pushDevices.token,
        set: { accountId, installationId: device.installationId, platform: device.platform, lastSeenAt: sql`now()` },
        setWhere: or(
          eq(pushDevices.accountId, accountId),
          eq(pushDevices.installationId, device.installationId),
        ),
      })
      .returning({ token: pushDevices.token });
    if (saved.length === 0) {
      return err(domainError("conflict", "PUSH_DEVICE_TAKEN", "El token está registrado por otra instalación"));
    }
    return ok(undefined);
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
