import type { PushMessage, PushOutcome, PushSender } from "../../src/modules/notifications/domain/ports/push-sender.js";

/** Guarda lo enviado; `outcomeFor` permite simular tokens inválidos o el proveedor caído. */
export class FakePushSender implements PushSender {
  readonly sent: PushMessage[] = [];
  outcomeFor: (message: PushMessage) => PushOutcome = () => ({ status: "accepted", ticketId: `fake-${this.sent.length}` });

  async send(messages: readonly PushMessage[]): Promise<readonly PushOutcome[]> {
    return messages.map((message) => {
      const outcome = this.outcomeFor(message);
      if (outcome.status === "accepted") this.sent.push(message);
      return outcome;
    });
  }
}
