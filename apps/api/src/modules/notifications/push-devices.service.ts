import { createHash, randomBytes } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import {
  PUSH_DEVICE_CHALLENGE_TYPE,
  type RegisterPushDeviceRequest,
  type RegisterPushDeviceResponse,
  type VerifyPushDeviceRequest,
} from "@delivery/shared";
import { and, asc, desc, eq, gt, inArray, lt, or, sql } from "drizzle-orm";
import { DbExecutor, UNIT_OF_WORK, type UnitOfWork } from "../../platform/db/index.js";
import type { PersonalDataSource } from "../../platform/privacy/index.js";
import { type AccountId, type DomainError, domainError, err, ok, type Result } from "../../shared-kernel/index.js";
import { PUSH_SENDER, type PushSender } from "./domain/ports/push-sender.js";
import { notificationLog, pushDeviceChallenges, pushDevices } from "./schema.js";

const CHALLENGE_TTL_MS = 10 * 60_000;
/** Como máximo un código por minuto a un mismo token, pida la cuenta que lo pida (evita llenar de avisos un teléfono ajeno). */
const CHALLENGE_COOLDOWN_MS = 60_000;
/** Como máximo esta cantidad de tokens distintos desafiados por cuenta y por hora. */
const CHALLENGES_PER_ACCOUNT_PER_HOUR = 5;
const rateLimited = (ms: number): RegisterPushDeviceResponse => ({
  status: "rate_limited",
  retryAfterSeconds: Math.max(1, Math.ceil(ms / 1000)),
});
const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

@Injectable()
export class PushDevicesService implements PersonalDataSource {
  readonly section = "pushDevices";

  constructor(
    private readonly executor: DbExecutor,
    @Inject(UNIT_OF_WORK) private readonly uow: UnitOfWork,
    @Inject(PUSH_SENDER) private readonly sender: PushSender,
  ) {}

  /**
   * Idempotente por token. Un token ya registrado se actualiza si es de la misma cuenta o trae el
   * mismo installationId (otra cuenta inició sesión en ese teléfono). Si no, conocer el token no basta:
   * se le envía un código y la transferencia espera a que esa instalación lo devuelva (verify).
   */
  async register(accountId: AccountId, device: RegisterPushDeviceRequest): Promise<RegisterPushDeviceResponse> {
    const saved = await this.executor
      .get()
      .insert(pushDevices)
      .values({ token: device.token, accountId, installationId: device.installationId, platform: device.platform })
      .onConflictDoUpdate({
        target: pushDevices.token,
        set: { accountId, installationId: device.installationId, platform: device.platform, lastSeenAt: sql`now()` },
        setWhere: or(eq(pushDevices.accountId, accountId), eq(pushDevices.installationId, device.installationId)),
      })
      .returning({ token: pushDevices.token });
    if (saved.length > 0) return { status: "registered" };
    return this.sendChallenge(accountId, device);
  }

  /** La instalación devuelve el código que recibió por push: el token pasa a esta cuenta. */
  async verify(accountId: AccountId, proof: VerifyPushDeviceRequest): Promise<Result<void, DomainError>> {
    return this.uow.run(async () => {
      const tx = this.executor.requireTx();
      const [challenge] = await tx
        .delete(pushDeviceChallenges)
        .where(
          and(
            eq(pushDeviceChallenges.token, proof.token),
            eq(pushDeviceChallenges.accountId, accountId),
            eq(pushDeviceChallenges.installationId, proof.installationId),
            eq(pushDeviceChallenges.codeHash, sha256(proof.code)),
            gt(pushDeviceChallenges.expiresAt, sql`now()`),
          ),
        )
        .returning();
      if (!challenge) {
        return err(domainError("rule_violation", "PUSH_DEVICE_CHALLENGE_INVALID", "Código inválido o vencido"));
      }
      await tx.delete(pushDeviceChallenges).where(eq(pushDeviceChallenges.token, proof.token));
      await tx
        .insert(pushDevices)
        .values({ token: proof.token, accountId, installationId: proof.installationId, platform: challenge.platform })
        .onConflictDoUpdate({
          target: pushDevices.token,
          set: { accountId, installationId: proof.installationId, platform: challenge.platform, lastSeenAt: sql`now()` },
        });
      return ok(undefined);
    });
  }

  private async sendChallenge(accountId: AccountId, device: RegisterPushDeviceRequest): Promise<RegisterPushDeviceResponse> {
    const now = Date.now();
    const db = this.executor.get();
    // Primero la cuota propia: no depende de lo que hagan otras cuentas.
    const [{ count }] = (await db
      .select({ count: sql<number>`count(*)::int` })
      .from(pushDeviceChallenges)
      .where(and(eq(pushDeviceChallenges.accountId, accountId), gt(pushDeviceChallenges.sentAt, new Date(now - 3_600_000))))) as [{ count: number }];
    if (count >= CHALLENGES_PER_ACCOUNT_PER_HOUR) return rateLimited(3_600_000);

    const [recentForToken] = await db
      .select({ accountId: pushDeviceChallenges.accountId, sentAt: pushDeviceChallenges.sentAt })
      .from(pushDeviceChallenges)
      .where(and(eq(pushDeviceChallenges.token, device.token), gt(pushDeviceChallenges.sentAt, new Date(now - CHALLENGE_COOLDOWN_MS))))
      .orderBy(desc(pushDeviceChallenges.sentAt))
      .limit(1);
    if (recentForToken) {
      // Solo se informa el tiempo exacto sobre el propio código; si es de otra cuenta, un valor fijo
      // (no revelar que alguien más está verificando ese token ni cuándo).
      const own = recentForToken.accountId === accountId;
      return rateLimited(own ? recentForToken.sentAt.getTime() + CHALLENGE_COOLDOWN_MS - now : CHALLENGE_COOLDOWN_MS);
    }

    const code = randomBytes(32).toString("base64url");
    const values = {
      token: device.token,
      accountId,
      installationId: device.installationId,
      platform: device.platform,
      codeHash: sha256(code),
      sentAt: new Date(now),
      expiresAt: new Date(now + CHALLENGE_TTL_MS),
    };
    const claimed = await db
      .insert(pushDeviceChallenges)
      .values(values)
      .onConflictDoUpdate({
        target: [pushDeviceChallenges.token, pushDeviceChallenges.accountId],
        set: values,
        setWhere: lt(pushDeviceChallenges.sentAt, new Date(now - CHALLENGE_COOLDOWN_MS)),
      })
      .returning({ token: pushDeviceChallenges.token });
    if (claimed.length === 0) return rateLimited(CHALLENGE_COOLDOWN_MS); // otra petición simultánea ya lo envió
    // Sin datos personales; la app en primer plano lo intercepta y no lo muestra.
    await this.sender.send([
      {
        to: device.token,
        title: "Activando avisos",
        body: "Abre la app para recibir avisos de tus pedidos en este teléfono.",
        data: { type: PUSH_DEVICE_CHALLENGE_TYPE, code },
      },
    ]);
    return { status: "verification_sent" };
  }

  /** Al cerrar sesión. Solo borra tokens propios; borrar uno inexistente no es error. */
  async unregister(accountId: AccountId, token: string): Promise<void> {
    await this.executor
      .get()
      .delete(pushDevices)
      .where(and(eq(pushDevices.token, token), eq(pushDevices.accountId, accountId)));
  }

  async tokensOf(accountId: string): Promise<string[]> {
    const rows = await this.executor.get().select({ token: pushDevices.token }).from(pushDevices).where(eq(pushDevices.accountId, accountId));
    return rows.map((row) => row.token);
  }

  /** Tokens que el proveedor reporta como inexistentes (app desinstalada). */
  async forget(tokens: readonly string[]): Promise<void> {
    if (tokens.length === 0) return;
    await this.executor.get().delete(pushDevices).where(inArray(pushDevices.token, [...tokens]));
  }

  /** Corre dentro de la transacción del relay (marca del inbox): borra tokens y desvincula el registro de avisos. */
  async eraseAllOf(accountId: AccountId): Promise<void> {
    const tx = this.executor.requireTx();
    await tx.delete(pushDevices).where(eq(pushDevices.accountId, accountId));
    await tx.delete(pushDeviceChallenges).where(eq(pushDeviceChallenges.accountId, accountId));
    await tx.update(notificationLog).set({ accountId: null }).where(eq(notificationLog.accountId, accountId));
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
