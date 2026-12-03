import type { EventSubscriber, PublishedEvent } from "../../../../platform/outbox/index.js";
import type { AccountId } from "../../../../shared-kernel/index.js";
import { ACCOUNT_DELETED, accountDeletedPayloadSchema } from "../../../identity/index.js";
import type { CustomerDataEraser } from "../../domain/ports/customer-data-eraser.js";

/** Al eliminarse la cuenta, borra físicamente perfil y direcciones (LOPDP, derecho de supresión). */
export class EraseCustomerDataOnAccountDeleted implements EventSubscriber {
  readonly name = "customers.erase_customer_data";
  readonly eventTypes = [ACCOUNT_DELETED];

  constructor(private readonly eraser: CustomerDataEraser) {}

  async handle(event: PublishedEvent): Promise<void> {
    const { accountId } = accountDeletedPayloadSchema.parse(event.payload);
    await this.eraser.eraseAllOf(accountId as AccountId);
  }
}
