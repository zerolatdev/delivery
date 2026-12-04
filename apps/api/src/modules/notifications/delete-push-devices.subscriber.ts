import type { EventSubscriber, PublishedEvent } from "../../platform/outbox/index.js";
import type { AccountId } from "../../shared-kernel/index.js";
import { ACCOUNT_DELETED, accountDeletedPayloadSchema } from "../identity/index.js";
import type { PushDevicesService } from "./push-devices.service.js";

/** Al eliminarse la cuenta, borra sus tokens y desvincula sus avisos del registro (LOPDP, supresión). */
export class DeletePushDevicesOnAccountDeleted implements EventSubscriber {
  readonly name = "notifications.delete_push_devices";
  readonly eventTypes = [ACCOUNT_DELETED];

  constructor(private readonly devices: PushDevicesService) {}

  async handle(event: PublishedEvent): Promise<void> {
    const { accountId } = accountDeletedPayloadSchema.parse(event.payload);
    await this.devices.eraseAllOf(accountId as AccountId);
  }
}
