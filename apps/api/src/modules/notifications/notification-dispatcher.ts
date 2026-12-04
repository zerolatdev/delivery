import { v7 as uuidv7 } from "uuid";
import { DbExecutor } from "../../platform/db/index.js";
import type { EventSubscriber, PublishedEvent } from "../../platform/outbox/index.js";
import type { PushOutcome, PushSender } from "./domain/ports/push-sender.js";
import type { RecipientDirectory } from "./domain/ports/recipient-directory.js";
import { notificationFor, ROUTED_EVENT_TYPES } from "./notification-routes.js";
import type { PushDevicesService } from "./push-devices.service.js";
import { notificationLog } from "./schema.js";

/** El proveedor no respondió para ningún dispositivo y vale la pena reintentar: el relay reintenta. */
export class PushTemporarilyUnavailable extends Error {
  constructor(reason: string) {
    super(`Push no disponible: ${reason}`);
    this.name = "PushTemporarilyUnavailable";
  }
}

type Failure = Extract<PushOutcome, { status: "failed" }>;

/**
 * Convierte hechos del outbox en avisos push. Corre dentro de la transacción del relay junto con la
 * marca del inbox: un evento repetido no se vuelve a enviar. El envío HTTP ocurre dentro de esa
 * transacción (tiempo límite de 10 s); si el commit fallara después de enviar, el reintento podría
 * repetir el aviso, lo que es aceptable para avisos de servicio.
 */
export class NotificationDispatcher implements EventSubscriber {
  readonly name = "notifications.dispatch_push";
  readonly eventTypes = ROUTED_EVENT_TYPES;

  constructor(
    private readonly executor: DbExecutor,
    private readonly devices: PushDevicesService,
    private readonly sender: PushSender,
    private readonly directory: RecipientDirectory,
  ) {}

  async handle(event: PublishedEvent): Promise<void> {
    const notification = notificationFor(event.type, event.payload);
    if (!notification) return;
    const { templateKey, audience, title, body, data } = notification;
    const accountIds = audience.type === "account" ? [audience.accountId] : await this.directory.availableCouriers();
    if (accountIds.length === 0) return;

    const targets = await Promise.all(accountIds.map(async (accountId) => ({ accountId, tokens: await this.devices.tokensOf(accountId) })));
    const messages = targets.flatMap((t) => t.tokens.map((to) => ({ accountId: t.accountId, message: { to, title, body, data } })));
    const outcomes = messages.length === 0 ? [] : await this.sender.send(messages.map((m) => m.message));
    await this.devices.forget(messages.filter((_, i) => outcomes[i]?.status === "invalid_token").map((m) => m.message.to));

    const failures = outcomes.filter((o): o is Failure => o.status === "failed");
    // Reintentar solo si nadie lo recibió; si alguien lo recibió, reintentar duplicaría el aviso.
    if (!outcomes.some((o) => o.status === "accepted") && failures.some((f) => f.retryable)) {
      throw new PushTemporarilyUnavailable(failures[0]!.reason);
    }

    await this.executor
      .requireTx()
      .insert(notificationLog)
      .values(
        targets.map(({ accountId, tokens }) => {
          const mine = outcomes.filter((_, i) => messages[i]?.accountId === accountId);
          const accepted = mine.find((o) => o.status === "accepted");
          const failure = mine.find((o): o is Failure => o.status === "failed");
          return {
            id: uuidv7(),
            eventId: event.id,
            accountId,
            templateKey,
            status: tokens.length === 0 ? ("no_devices" as const) : accepted ? ("sent" as const) : ("failed" as const),
            devices: tokens.length,
            ticketId: accepted?.status === "accepted" ? accepted.ticketId : null,
            error: failure?.reason ?? null,
          };
        }),
      )
      .onConflictDoNothing();
  }
}
