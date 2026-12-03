import { eq } from "drizzle-orm";
import type { DbExecutor } from "../../../../platform/db/index.js";
import type { AccountId } from "../../../../shared-kernel/index.js";
import type { CustomerDataEraser } from "../../domain/ports/customer-data-eraser.js";
import { addresses, customerProfiles } from "./customers.schema.js";

export class DrizzleCustomerDataEraser implements CustomerDataEraser {
  constructor(private readonly executor: DbExecutor) {}

  async eraseAllOf(accountId: AccountId): Promise<void> {
    const tx = this.executor.requireTx(); // perfil y direcciones juntos, con la marca del inbox
    await tx.delete(addresses).where(eq(addresses.accountId, accountId));
    await tx.delete(customerProfiles).where(eq(customerProfiles.accountId, accountId));
  }
}
