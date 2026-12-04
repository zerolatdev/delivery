import { v7 as uuidv7 } from "uuid";
import { DbExecutor } from "../../platform/db/index.js";
import type { EventSubscriber, PublishedEvent } from "../../platform/outbox/index.js";
import type { PushOutcome, PushSender } from "./domain/ports/push-sender.js";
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
  ) {}

  async handle(event: PublishedEvent): Promise<void> {
    const notification = notificationFor(event.type, event.payload);
    if (!notification) return;
    const { templateKey, accountId, title, body, data } = notification;

    const tokens = await this.devices.tokensOf(accountId);
    const outcomes = tokens.length === 0 ? [] : await this.sender.send(tokens.map((to) => ({ to, title, body, data })));
    await this.devices.forget(tokens.filter((_, i) => outcomes[i]?.status === "invalid_token"));

    const accepted = outcomes.find((o) => o.status === "accepted");
    const failures = outcomes.filter((o): o is Extract<PushOutcome, { status: "failed" }> => o.status === "failed");
    // Reintentar solo si nadie lo recibió; si un dispositivo lo recibió, reintentar duplicaría el aviso.
    if (!accepted && failures.some((f) => f.retryable)) throw new PushTemporarilyUnavailable(failures[0]!.reason);

    await this.executor
      .requireTx()
      .insert(notificationLog)
      .values({
        id: uuidv7(),
        eventId: event.id,
        accountId,
        templateKey,
        status: tokens.length === 0 ? "no_devices" : accepted ? "sent" : "failed",
        devices: tokens.length,
        ticketId: accepted?.status === "accepted" ? accepted.ticketId : null,
        error: failures[0]?.reason ?? null,
      })
      .onConflictDoNothing();
  }
}
