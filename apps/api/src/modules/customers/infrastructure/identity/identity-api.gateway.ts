import type { DomainError, Result } from "../../../../shared-kernel/index.js";
import type { IdentityApi } from "../../../identity/index.js";
import type { IdentityGateway, RegisterCustomerAccountInput, RegisteredAccount } from "../../domain/ports/identity-gateway.js";

export class IdentityApiGateway implements IdentityGateway {
  constructor(private readonly identity: IdentityApi) {}

  registerCustomerAccount(input: RegisterCustomerAccountInput): Promise<Result<RegisteredAccount, DomainError>> {
    return this.identity.registerAccount({ ...input, role: "customer" });
  }
}
