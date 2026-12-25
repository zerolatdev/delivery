import { and, desc, eq, isNull, lte, or, sql } from "drizzle-orm";
import type { DbExecutor } from "../../../../platform/db/index.js";
import type { CommissionRates } from "../../domain/ports/commission-rates.js";
import { commissionRates } from "./finance.schema.js";

export class DrizzleCommissionRates implements CommissionRates {
  constructor(private readonly executor: DbExecutor) {}

  async bpsFor(storeId: string, at: Date): Promise<number> {
    const [row] = await this.executor
      .get()
      .select({ rateBps: commissionRates.rateBps })
      .from(commissionRates)
      .where(and(or(eq(commissionRates.storeId, storeId), isNull(commissionRates.storeId)), lte(commissionRates.validFrom, at)))
      .orderBy(sql`${commissionRates.storeId} is null`, desc(commissionRates.validFrom))
      .limit(1);
    if (!row) throw new Error("No hay una comisión vigente");
    return row.rateBps;
  }
}
