import { Module } from "@nestjs/common";
import { DbExecutor } from "../../platform/db/index.js";
import { FixOrderTerms } from "./application/fix-order-terms/fix-order-terms.handler.js";
import { COMMISSION_RATES, type CommissionRates } from "./domain/ports/commission-rates.js";
import { ORDER_TERMS_REPOSITORY, type OrderTermsRepository } from "./domain/ports/order-terms.repository.js";
import { FINANCE_API, type FinanceApi } from "./finance.api.js";
import { DrizzleCommissionRates } from "./infrastructure/persistence/drizzle-commission-rates.js";
import { DrizzleOrderTermsRepository } from "./infrastructure/persistence/drizzle-order-terms.repository.js";

@Module({
  providers: [
    { provide: COMMISSION_RATES, inject: [DbExecutor], useFactory: (ex: DbExecutor) => new DrizzleCommissionRates(ex) },
    { provide: ORDER_TERMS_REPOSITORY, inject: [DbExecutor], useFactory: (ex: DbExecutor) => new DrizzleOrderTermsRepository(ex) },
    {
      provide: FixOrderTerms,
      inject: [ORDER_TERMS_REPOSITORY, COMMISSION_RATES],
      useFactory: (terms: OrderTermsRepository, rates: CommissionRates) => new FixOrderTerms(terms, rates, () => new Date()),
    },
    {
      provide: FINANCE_API,
      inject: [FixOrderTerms],
      useFactory: (fix: FixOrderTerms): FinanceApi => ({ fixOrderTerms: (input) => fix.execute(input) }),
    },
  ],
  exports: [FINANCE_API],
})
export class FinanceModule {}
