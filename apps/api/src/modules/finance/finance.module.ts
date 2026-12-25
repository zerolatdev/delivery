import { Module } from "@nestjs/common";
import { v7 as uuidv7 } from "uuid";
import { ENV, type Env } from "../../platform/config/index.js";
import { DbExecutor, UNIT_OF_WORK, type UnitOfWork } from "../../platform/db/index.js";
import { Money } from "../../shared-kernel/index.js";
import { CATALOG_API, type CatalogApi, CatalogModule } from "../catalog/index.js";
import { IDENTITY_API, type IdentityApi, IdentityModule } from "../identity/index.js";
import { FixOrderTerms } from "./application/fix-order-terms/fix-order-terms.handler.js";
import { GetCourierCash } from "./application/get-courier-cash/get-courier-cash.handler.js";
import { GetOrderPayout } from "./application/get-order-payout/get-order-payout.handler.js";
import { ListCourierBalances } from "./application/list-courier-balances/list-courier-balances.handler.js";
import { PostEntriesOnOrderMoneyFact } from "./application/post-order-entries/order-money.subscriber.js";
import { PostOrderEntries } from "./application/post-order-entries/post-order-entries.handler.js";
import { RecordAdjustment } from "./application/record-adjustment/record-adjustment.handler.js";
import { CourierEntryRecorder } from "./application/record-courier-payment/courier-entry-recorder.js";
import { RecordCourierPayment } from "./application/record-courier-payment/record-courier-payment.handler.js";
import { COMMISSION_RATES, type CommissionRates } from "./domain/ports/commission-rates.js";
import { COURIER_DIRECTORY, type CourierDirectory } from "./domain/ports/courier-directory.js";
import { JOURNAL_REPOSITORY, type JournalRepository } from "./domain/ports/journal.repository.js";
import { MERCHANT_STORE_LOOKUP, type MerchantStoreLookup } from "./domain/ports/merchant-store-lookup.js";
import { ORDER_TERMS_REPOSITORY, type OrderTermsRepository } from "./domain/ports/order-terms.repository.js";
import { FINANCE_API, type FinanceApi } from "./finance.api.js";
import { AdminFinanceController } from "./infrastructure/http/admin-finance.controller.js";
import { CourierCashController } from "./infrastructure/http/courier-cash.controller.js";
import { MerchantPayoutController } from "./infrastructure/http/merchant-payout.controller.js";
import { DrizzleCommissionRates } from "./infrastructure/persistence/drizzle-commission-rates.js";
import { DrizzleJournalRepository } from "./infrastructure/persistence/drizzle-journal.repository.js";
import { DrizzleOrderTermsRepository } from "./infrastructure/persistence/drizzle-order-terms.repository.js";

/** Suscriptores de eventos de finance; app.module.ts los pasa al relay del outbox. */
export const FINANCE_SUBSCRIBERS = Symbol("FINANCE_SUBSCRIBERS");

@Module({
  imports: [CatalogModule, IdentityModule],
  controllers: [CourierCashController, AdminFinanceController, MerchantPayoutController],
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
      provide: CourierEntryRecorder,
      inject: [UNIT_OF_WORK, JOURNAL_REPOSITORY],
      useFactory: (uow: UnitOfWork, journal: JournalRepository) => new CourierEntryRecorder(uow, journal, uuidv7, () => new Date()),
    },
    {
      provide: RecordCourierPayment,
      inject: [CourierEntryRecorder],
      useFactory: (recorder: CourierEntryRecorder) => new RecordCourierPayment(recorder),
    },
    {
      provide: COURIER_DIRECTORY,
      inject: [IDENTITY_API],
      useFactory: (identity: IdentityApi): CourierDirectory => ({ isCourier: (id) => identity.isCourier(id) }),
    },
    {
      provide: RecordAdjustment,
      inject: [CourierEntryRecorder, COURIER_DIRECTORY, JOURNAL_REPOSITORY],
      useFactory: (recorder: CourierEntryRecorder, couriers: CourierDirectory, journal: JournalRepository) =>
        new RecordAdjustment(recorder, couriers, journal),
    },
    {
      provide: ListCourierBalances,
      inject: [JOURNAL_REPOSITORY],
      useFactory: (journal: JournalRepository) => new ListCourierBalances(journal),
    },
    {
      provide: MERCHANT_STORE_LOOKUP,
      inject: [CATALOG_API],
      useFactory: (catalog: CatalogApi): MerchantStoreLookup => ({ storeIdOf: (accountId) => catalog.storeIdOfOwner(accountId) }),
    },
    {
      provide: GetOrderPayout,
      inject: [MERCHANT_STORE_LOOKUP, ORDER_TERMS_REPOSITORY],
      useFactory: (stores: MerchantStoreLookup, terms: OrderTermsRepository) => new GetOrderPayout(stores, terms),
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
