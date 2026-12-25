import { Module } from "@nestjs/common";
import { v7 as uuidv7 } from "uuid";
import { ENV, type Env } from "../../platform/config/index.js";
import { DbExecutor } from "../../platform/db/index.js";
import { Money } from "../../shared-kernel/index.js";
import { FixOrderTerms } from "./application/fix-order-terms/fix-order-terms.handler.js";
import { GetCourierCash } from "./application/get-courier-cash/get-courier-cash.handler.js";
import { PostEntriesOnOrderMoneyFact } from "./application/post-order-entries/order-money.subscriber.js";
import { PostOrderEntries } from "./application/post-order-entries/post-order-entries.handler.js";
import { COMMISSION_RATES, type CommissionRates } from "./domain/ports/commission-rates.js";
import { JOURNAL_REPOSITORY, type JournalRepository } from "./domain/ports/journal.repository.js";
import { ORDER_TERMS_REPOSITORY, type OrderTermsRepository } from "./domain/ports/order-terms.repository.js";
import { FINANCE_API, type FinanceApi } from "./finance.api.js";
import { CourierCashController } from "./infrastructure/http/courier-cash.controller.js";
import { DrizzleCommissionRates } from "./infrastructure/persistence/drizzle-commission-rates.js";
import { DrizzleJournalRepository } from "./infrastructure/persistence/drizzle-journal.repository.js";
import { DrizzleOrderTermsRepository } from "./infrastructure/persistence/drizzle-order-terms.repository.js";

/** Suscriptores de eventos de finance; app.module.ts los pasa al relay del outbox. */
export const FINANCE_SUBSCRIBERS = Symbol("FINANCE_SUBSCRIBERS");

@Module({
  controllers: [CourierCashController],
  providers: [
    { provide: COMMISSION_RATES, inject: [DbExecutor], useFactory: (ex: DbExecutor) => new DrizzleCommissionRates(ex) },
    { provide: ORDER_TERMS_REPOSITORY, inject: [DbExecutor], useFactory: (ex: DbExecutor) => new DrizzleOrderTermsRepository(ex) },
    { provide: JOURNAL_REPOSITORY, inject: [DbExecutor], useFactory: (ex: DbExecutor) => new DrizzleJournalRepository(ex) },
    {
      provide: FixOrderTerms,
      inject: [ORDER_TERMS_REPOSITORY, COMMISSION_RATES],
      useFactory: (terms: OrderTermsRepository, rates: CommissionRates) => new FixOrderTerms(terms, rates, () => new Date()),
    },
    {
      provide: GetCourierCash,
      inject: [JOURNAL_REPOSITORY, ENV],
      useFactory: (journal: JournalRepository, env: Env) => {
        const limit = Money.fromCents(env.COURIER_CASH_LIMIT_CENTS);
        if (!limit.ok) throw new Error(limit.error.message);
        return new GetCourierCash(journal, limit.value);
      },
    },
    {
      provide: FINANCE_API,
      inject: [FixOrderTerms, GetCourierCash],
      useFactory: (fix: FixOrderTerms, cash: GetCourierCash): FinanceApi => ({
        fixOrderTerms: (input) => fix.execute(input),
        courierCanTakeCash: (courierId) => cash.canAccept(courierId),
      }),
    },
    {
      provide: FINANCE_SUBSCRIBERS,
      inject: [JOURNAL_REPOSITORY, ORDER_TERMS_REPOSITORY],
      useFactory: (journal: JournalRepository, terms: OrderTermsRepository) => [
        new PostEntriesOnOrderMoneyFact(new PostOrderEntries(journal, terms, uuidv7)),
      ],
    },
  ],
  exports: [FINANCE_API, FINANCE_SUBSCRIBERS],
})
export class FinanceModule {}
