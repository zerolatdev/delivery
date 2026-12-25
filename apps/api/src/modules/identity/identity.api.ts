import type { Result } from "../../shared-kernel/index.js";
import type {
  RegisterAccountCommand,
  RegisterAccountError,
  RegisterAccountOutcome,
} from "./application/register-account/register-account.command.js";

/** Fachada de identity para otros módulos. */
export interface IdentityApi {
  /** Registro idempotente: reintentar con los mismos datos converge. */
  registerAccount(cmd: RegisterAccountCommand): Promise<Result<RegisterAccountOutcome, RegisterAccountError>>;
  /** La cuenta existe y tiene el rol de repartidor, en cualquier estado. */
  isCourier(accountId: string): Promise<boolean>;
}

export const IDENTITY_API = Symbol("IDENTITY_API");

/** Suscriptores de eventos de identity; app.module.ts los pasa al relay del outbox. */
export const IDENTITY_SUBSCRIBERS = Symbol("IDENTITY_SUBSCRIBERS");

/** Fuentes de la exportación de datos personales; app.module.ts las pasa a PrivacyModule. */
export const IDENTITY_DATA_SOURCES = Symbol("IDENTITY_DATA_SOURCES");
