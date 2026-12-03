import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Post, Put, Req } from "@nestjs/common";
import {
  type AcceptLegalDocumentsRequest,
  acceptLegalDocumentsRequestSchema,
  type ConsentState,
  type MeResponse,
  type SetMarketingConsentRequest,
  setMarketingConsentRequestSchema,
} from "@delivery/shared";
import type { Request } from "express";
import { CurrentPrincipal, type Principal } from "../../../../platform/auth/index.js";
import { unwrapOrThrow, ZodBody } from "../../../../platform/http/index.js";
import { AcceptLegalDocuments } from "../../application/accept-legal-documents/accept-legal-documents.handler.js";
import { DeleteAccount } from "../../application/delete-account/delete-account.handler.js";
import type { ConsentStateView } from "../../application/consents/consent-state.js";
import { GetMe } from "../../application/get-me/get-me.handler.js";
import { SetMarketingConsent } from "../../application/set-marketing-consent/set-marketing-consent.handler.js";

const evidenceOf = (req: Request) => ({ ip: req.ip ?? null, userAgent: req.get("user-agent")?.slice(0, 512) ?? null });
const toConsentState = (state: ConsentStateView): ConsentState => ({
  marketing: state.marketing,
  pendingAcceptances: [...state.pendingAcceptances],
});

@Controller("me")
export class MeController {
  constructor(
    private readonly getMe: GetMe,
    private readonly setMarketing: SetMarketingConsent,
    private readonly acceptLegal: AcceptLegalDocuments,
    private readonly deleteAccount: DeleteAccount,
  ) {}

  /** 202: la cuenta queda eliminada ya; Supabase y los datos de otros módulos se borran por evento. */
  @Delete()
  @HttpCode(HttpStatus.ACCEPTED)
  async delete(@CurrentPrincipal() principal: Principal): Promise<void> {
    unwrapOrThrow(await this.deleteAccount.execute(principal.accountId));
  }

  @Get()
  async get(@CurrentPrincipal() principal: Principal): Promise<MeResponse> {
    const { id, email, status, roles, consents } = unwrapOrThrow(await this.getMe.execute(principal.accountId));
    return { account: { id, email, status }, roles: [...roles], consents: toConsentState(consents) };
  }

  @Put("consents/marketing")
  async putMarketing(
    @CurrentPrincipal() principal: Principal,
    @Body(new ZodBody(setMarketingConsentRequestSchema)) body: SetMarketingConsentRequest,
    @Req() req: Request,
  ): Promise<ConsentState> {
    const state = await this.setMarketing.execute({ accountId: principal.accountId, ...body, evidence: evidenceOf(req) });
    return toConsentState(unwrapOrThrow(state));
  }

  /** Idempotente: aceptar lo ya aceptado no agrega registros. */
  @Post("legal-acceptances")
  @HttpCode(HttpStatus.OK)
  async acceptLegalDocuments(
    @CurrentPrincipal() principal: Principal,
    @Body(new ZodBody(acceptLegalDocumentsRequestSchema)) body: AcceptLegalDocumentsRequest,
    @Req() req: Request,
  ): Promise<ConsentState> {
    const state = await this.acceptLegal.execute({ accountId: principal.accountId, ...body, evidence: evidenceOf(req) });
    return toConsentState(unwrapOrThrow(state));
  }
}
