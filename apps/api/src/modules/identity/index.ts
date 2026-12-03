export type {
  RegisterAccountCommand,
  RegisterAccountError,
  RegisterAccountOutcome,
} from "./application/register-account/register-account.command.js";
export type { ConsentEvidence } from "./domain/ports/consent.repository.js";
export { IDENTITY_API, IDENTITY_DATA_SOURCES, IDENTITY_SUBSCRIBERS, type IdentityApi } from "./identity.api.js";
export { ACCOUNT_DELETED, type AccountDeletedPayload, accountDeletedPayloadSchema } from "./public-events.js";
export { IdentityModule } from "./identity.module.js";
