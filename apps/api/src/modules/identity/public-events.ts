import { z } from "zod";

// Eventos que identity publica en el outbox. Los consumidores importan tipo y esquema desde index.ts.
export const ACCOUNT_DELETED = "identity.account_deleted";

export const accountDeletedPayloadSchema = z.object({
  accountId: z.uuid(),
  occurredAt: z.iso.datetime({ offset: true }),
});

export type AccountDeletedPayload = z.infer<typeof accountDeletedPayloadSchema>;
