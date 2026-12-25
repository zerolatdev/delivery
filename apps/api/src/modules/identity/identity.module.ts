import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { v7 as uuidv7 } from "uuid";
import { AuthGuard, PRINCIPAL_RESOLVER } from "../../platform/auth/index.js";
import { ENV, type Env } from "../../platform/config/index.js";
import { DB, type Db, DbExecutor, UNIT_OF_WORK, type UnitOfWork } from "../../platform/db/index.js";
import { OUTBOX_WRITER, type OutboxWriter } from "../../platform/outbox/index.js";
import type { AccountId } from "../../shared-kernel/index.js";
import { LEGAL_API, type LegalApi, LegalModule } from "../legal/index.js";
import { AcceptLegalDocuments } from "./application/accept-legal-documents/accept-legal-documents.handler.js";
import { DeleteAccount } from "./application/delete-account/delete-account.handler.js";
import { DeleteAuthUserOnAccountDeleted } from "./application/delete-auth-user/delete-auth-user.subscriber.js";
import { GetMe } from "./application/get-me/get-me.handler.js";
import { RegisterAccount } from "./application/register-account/register-account.handler.js";
import { SetMarketingConsent } from "./application/set-marketing-consent/set-marketing-consent.handler.js";
import { ResolvePrincipal } from "./application/resolve-principal/resolve-principal.handler.js";
import { ACCESS_TOKEN_VERIFIER, type AccessTokenVerifier } from "./domain/ports/access-token-verifier.js";
import { ACCOUNT_READER, type AccountReader } from "./domain/ports/account-reader.js";
import { ACCOUNT_REPOSITORY, type AccountRepository } from "./domain/ports/account.repository.js";
import { AUTH_PROVIDER, type AuthProvider } from "./domain/ports/auth-provider.js";
import { CONSENT_REPOSITORY, type ConsentRepository } from "./domain/ports/consent.repository.js";
import { LEGAL_CATALOG, type LegalCatalog } from "./domain/ports/legal-catalog.js";
import { IDENTITY_API, IDENTITY_DATA_SOURCES, IDENTITY_SUBSCRIBERS, type IdentityApi } from "./identity.api.js";
import { JoseAccessTokenVerifier } from "./infrastructure/auth/jose-access-token-verifier.js";
import { SupabaseAuthProvider } from "./infrastructure/auth/supabase-auth-provider.js";
import { MeController } from "./infrastructure/http/me.controller.js";
import { IdentityPersonalDataSource } from "./infrastructure/privacy/identity-personal-data.source.js";
import { LegalApiCatalog } from "./infrastructure/legal/legal-api.catalog.js";
import { DrizzleAccountReader } from "./infrastructure/persistence/drizzle-account-reader.js";
import { DrizzleAccountRepository } from "./infrastructure/persistence/drizzle-account.repository.js";
import { DrizzleConsentRepository } from "./infrastructure/persistence/drizzle-consent.repository.js";

@Module({
  imports: [LegalModule],
  controllers: [MeController],
  providers: [
    { provide: ACCESS_TOKEN_VERIFIER, inject: [ENV], useFactory: (env: Env) => new JoseAccessTokenVerifier(env.SUPABASE_URL) },
    {
      provide: AUTH_PROVIDER,
      inject: [ENV],
      useFactory: (env: Env) => new SupabaseAuthProvider(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY),
    },
    { provide: ACCOUNT_READER, inject: [DB], useFactory: (db: Db) => new DrizzleAccountReader(db) },
    { provide: ACCOUNT_REPOSITORY, inject: [DbExecutor], useFactory: (ex: DbExecutor) => new DrizzleAccountRepository(ex) },
    { provide: CONSENT_REPOSITORY, inject: [DbExecutor], useFactory: (ex: DbExecutor) => new DrizzleConsentRepository(ex) },
    { provide: LEGAL_CATALOG, inject: [LEGAL_API], useFactory: (legal: LegalApi) => new LegalApiCatalog(legal) },
    {
      provide: PRINCIPAL_RESOLVER,
      inject: [ACCESS_TOKEN_VERIFIER, ACCOUNT_READER],
      useFactory: (verifier: AccessTokenVerifier, accounts: AccountReader) => new ResolvePrincipal(verifier, accounts),
    },
    {
      provide: GetMe,
      inject: [ACCOUNT_READER, CONSENT_REPOSITORY, LEGAL_CATALOG],
      useFactory: (accounts: AccountReader, consents: ConsentRepository, legal: LegalCatalog) => new GetMe(accounts, consents, legal),
    },
    {
      provide: SetMarketingConsent,
      inject: [UNIT_OF_WORK, CONSENT_REPOSITORY, LEGAL_CATALOG],
      useFactory: (uow: UnitOfWork, consents: ConsentRepository, legal: LegalCatalog) =>
        new SetMarketingConsent(uow, consents, legal, () => new Date()),
    },
    {
      provide: AcceptLegalDocuments,
      inject: [UNIT_OF_WORK, CONSENT_REPOSITORY, LEGAL_CATALOG],
      useFactory: (uow: UnitOfWork, consents: ConsentRepository, legal: LegalCatalog) =>
        new AcceptLegalDocuments(uow, consents, legal, () => new Date()),
    },
    {
      provide: RegisterAccount,
      inject: [UNIT_OF_WORK, ACCOUNT_REPOSITORY, CONSENT_REPOSITORY, AUTH_PROVIDER, LEGAL_CATALOG],
      useFactory: (
        uow: UnitOfWork,
        accounts: AccountRepository,
        consents: ConsentRepository,
        authProvider: AuthProvider,
        legalCatalog: LegalCatalog,
      ) =>
        new RegisterAccount({
          uow,
          accounts,
          consents,
          authProvider,
          legalCatalog,
          newAccountId: () => uuidv7() as AccountId,
          now: () => new Date(),
        }),
    },
    {
      provide: DeleteAccount,
      inject: [UNIT_OF_WORK, ACCOUNT_REPOSITORY, CONSENT_REPOSITORY, OUTBOX_WRITER],
      useFactory: (uow: UnitOfWork, accounts: AccountRepository, consents: ConsentRepository, outbox: OutboxWriter) =>
        new DeleteAccount(uow, accounts, consents, outbox, () => new Date()),
    },
    {
      provide: IDENTITY_SUBSCRIBERS,
      inject: [AUTH_PROVIDER],
      useFactory: (authProvider: AuthProvider) => [new DeleteAuthUserOnAccountDeleted(authProvider)],
    },
    { provide: IDENTITY_DATA_SOURCES, inject: [DbExecutor], useFactory: (ex: DbExecutor) => [new IdentityPersonalDataSource(ex)] },
    {
      provide: IDENTITY_API,
      inject: [RegisterAccount, ACCOUNT_READER],
      useFactory: (register: RegisterAccount, accounts: AccountReader): IdentityApi => ({
        registerAccount: (cmd) => register.execute(cmd),
        isCourier: async (id) => (await accounts.findById(id as AccountId))?.roles.some((r) => r.role === "courier") ?? false,
      }),
    },
    // El guard es de platform, pero se registra aquí: identity es quien sabe resolver el principal.
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
  exports: [IDENTITY_API, IDENTITY_SUBSCRIBERS, IDENTITY_DATA_SOURCES],
})
export class IdentityModule {}
