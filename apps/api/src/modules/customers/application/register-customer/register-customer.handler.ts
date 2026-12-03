import { type DomainError, ok, type Result } from "../../../../shared-kernel/index.js";
import { validateProfileData } from "../../domain/customer-profile.js";
import type { CustomerProfileRepository } from "../../domain/ports/customer-profile.repository.js";
import type { IdentityGateway, RegisterCustomerAccountInput } from "../../domain/ports/identity-gateway.js";

export interface RegisterCustomerCommand extends RegisterCustomerAccountInput {
  readonly fullName: string;
  readonly phone: string;
}

/**
 * Cliente = cuenta (identity) + perfil (customers). Si el perfil falla después de crear la cuenta,
 * el reintento repite el registro (idempotente) y completa el perfil: converge sin compensación.
 */
export class RegisterCustomer {
  constructor(
    private readonly identity: IdentityGateway,
    private readonly profiles: CustomerProfileRepository,
  ) {}

  async execute(cmd: RegisterCustomerCommand): Promise<Result<void, DomainError>> {
    // Antes de crear la cuenta: un teléfono inválido no debe dejar una cuenta a medias.
    const data = validateProfileData(cmd);
    if (!data.ok) return data;

    const account = await this.identity.registerCustomerAccount(cmd);
    if (!account.ok) return account;
    if (account.value.status === "registered") {
      // Celular sin verificar; la persona revisa y corrige el perfil al confirmar el correo.
      await this.profiles.insertIfAbsent({ accountId: account.value.accountId, ...data.value, phoneVerifiedAt: null });
    }
    return ok(undefined);
  }
}
