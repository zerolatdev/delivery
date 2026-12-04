import type { EventSubscriber, PublishedEvent } from "../../platform/outbox/index.js";
import type { AccountId } from "../../shared-kernel/index.js";
import { ACCOUNT_DELETED, accountDeletedPayloadSchema } from "../identity/index.js";
import type { PushDevicesService } from "./push-devices.service.js";

/** Al eliminarse la cuenta, deja de enviarle avisos y borra sus tokens (LOPDP, supresión). */
export class DeletePushDevicesOnAccountDeleted implements EventSubscriber {
  readonly name = "notifications.delete_push_devices";
  readonly eventTypes = [ACCOUNT_DELETED];

  constructor(private readonly devices: PushDevicesService) {}

  async handle(event: PublishedEvent): Promise<void> {
    const { accountId } = accountDeletedPayloadSchema.parse(event.payload);
    await this.devices.deleteAllOf(accountId as AccountId);
  }
}
