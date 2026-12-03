import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { AuthGuard, PRINCIPAL_RESOLVER } from "../../platform/auth/index.js";
import { ENV, type Env } from "../../platform/config/index.js";
import { DB, type Db } from "../../platform/db/index.js";
import { GetMe } from "./application/get-me/get-me.handler.js";
import { ResolvePrincipal } from "./application/resolve-principal/resolve-principal.handler.js";
import { ACCESS_TOKEN_VERIFIER, type AccessTokenVerifier } from "./domain/ports/access-token-verifier.js";
import { ACCOUNT_READER, type AccountReader } from "./domain/ports/account-reader.js";
import { JoseAccessTokenVerifier } from "./infrastructure/auth/jose-access-token-verifier.js";
import { MeController } from "./infrastructure/http/me.controller.js";
import { DrizzleAccountReader } from "./infrastructure/persistence/drizzle-account-reader.js";

@Module({
  controllers: [MeController],
  providers: [
    { provide: ACCESS_TOKEN_VERIFIER, inject: [ENV], useFactory: (env: Env) => new JoseAccessTokenVerifier(env.SUPABASE_URL) },
    { provide: ACCOUNT_READER, inject: [DB], useFactory: (db: Db) => new DrizzleAccountReader(db) },
    {
      provide: PRINCIPAL_RESOLVER,
      inject: [ACCESS_TOKEN_VERIFIER, ACCOUNT_READER],
      useFactory: (verifier: AccessTokenVerifier, accounts: AccountReader) => new ResolvePrincipal(verifier, accounts),
    },
    { provide: GetMe, inject: [ACCOUNT_READER], useFactory: (accounts: AccountReader) => new GetMe(accounts) },
    // El guard es de platform, pero se registra aquí: identity es quien sabe resolver el principal.
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
})
export class IdentityModule {}
