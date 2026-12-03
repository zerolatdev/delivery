import { type AccountId, domainError, err, ok, type DomainError, type Result } from "../../../../shared-kernel/index.js";
import type { AccountView } from "../../domain/account-access.js";
import type { AccountReader } from "../../domain/ports/account-reader.js";

export class GetMe {
  constructor(private readonly accounts: AccountReader) {}

  async execute(accountId: AccountId): Promise<Result<AccountView, DomainError<"ACCOUNT_NOT_FOUND">>> {
    const account = await this.accounts.findById(accountId);
    return account ? ok(account) : err(domainError("not_found", "ACCOUNT_NOT_FOUND", "La cuenta no existe"));
  }
}
