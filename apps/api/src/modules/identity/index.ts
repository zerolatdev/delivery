export type {
  RegisterAccountCommand,
  RegisterAccountError,
  RegisterAccountOutcome,
} from "./application/register-account/register-account.command.js";
export type { ConsentEvidence } from "./domain/ports/consent.repository.js";
export { IDENTITY_API, type IdentityApi } from "./identity.api.js";
export { IdentityModule } from "./identity.module.js";
