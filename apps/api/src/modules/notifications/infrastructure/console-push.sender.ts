import { Logger } from "@nestjs/common";
import type { PushMessage, PushOutcome, PushSender } from "../domain/ports/push-sender.js";

/** Desarrollo y pruebas: registra el aviso en el log en vez de enviarlo. */
export class ConsolePushSender implements PushSender {
  private readonly logger = new Logger("ConsolePushSender");
  private sequence = 0;

  async send(messages: readonly PushMessage[]): Promise<readonly PushOutcome[]> {
    return messages.map((message) => {
      this.logger.log(`push → ${message.title}: ${message.body}`);
      return { status: "accepted", ticketId: `console-${++this.sequence}` };
    });
  }
}
