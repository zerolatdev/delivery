import { asc, eq } from "drizzle-orm";
import type { DbExecutor } from "../../../../platform/db/index.js";
import type { PersonalDataSource } from "../../../../platform/privacy/index.js";
import type { AccountId } from "../../../../shared-kernel/index.js";
import { addresses, customerProfiles } from "../persistence/customers.schema.js";

/** Sección "customer": perfil y direcciones guardadas, también las borradas lógicamente (siguen almacenadas). */
export class CustomersPersonalDataSource implements PersonalDataSource {
  readonly section = "customer";

  constructor(private readonly executor: DbExecutor) {}

  async exportFor(accountId: AccountId): Promise<unknown> {
    const db = this.executor.get();
    const [profile] = await db
      .select({
        fullName: customerProfiles.fullName,
        phone: customerProfiles.phone,
        phoneVerifiedAt: customerProfiles.phoneVerifiedAt,
        createdAt: customerProfiles.createdAt,
        updatedAt: customerProfiles.updatedAt,
      })
      .from(customerProfiles)
      .where(eq(customerProfiles.accountId, accountId));
    const rows = await db.select().from(addresses).where(eq(addresses.accountId, accountId)).orderBy(asc(addresses.createdAt));
    return {
      profile: profile ?? null,
      addresses: rows.map((a) => ({
        id: a.id,
        label: a.label,
        location: { lat: a.location.lat, lng: a.location.lng },
        reference: a.reference,
        street: a.street,
        neighborhood: a.neighborhood,
        isDefault: a.isDefault,
        createdAt: a.createdAt,
        updatedAt: a.updatedAt,
        deletedAt: a.deletedAt,
      })),
    };
  }
}
