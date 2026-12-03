import type { EventSubscriber, PublishedEvent } from "../../../../platform/outbox/index.js";
import type { AccountId } from "../../../../shared-kernel/index.js";
import type { AuthProvider } from "../../domain/ports/auth-provider.js";
import { ACCOUNT_DELETED, accountDeletedPayloadSchema } from "../../public-events.js";

/** Borra el usuario de Supabase Auth tras eliminar la cuenta. Si Supabase falla, el relay reintenta. */
export class DeleteAuthUserOnAccountDeleted implements EventSubscriber {
  readonly name = "identity.delete_auth_user";
  readonly eventTypes = [ACCOUNT_DELETED];

  constructor(private readonly authProvider: AuthProvider) {}

  async handle(event: PublishedEvent): Promise<void> {
    const { accountId } = accountDeletedPayloadSchema.parse(event.payload);
    const deleted = await this.authProvider.deleteUser(accountId as AccountId);
    if (!deleted.ok) throw new Error(deleted.error.code);
  }
}
