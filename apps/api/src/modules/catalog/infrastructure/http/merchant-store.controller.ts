import { Body, Controller, Delete, Get, HttpCode, Post, Put } from "@nestjs/common";
import {
  type MerchantStoreResponse,
  type PauseStoreRequest,
  pauseStoreRequestSchema,
  type SetScheduleRequest,
  setScheduleRequestSchema,
  type UpsertStoreRequest,
  upsertStoreRequestSchema,
} from "@delivery/shared";
import { CurrentPrincipal, type Principal, RequireRoles } from "../../../../platform/auth/index.js";
import { unwrapOrThrow, ZodBody } from "../../../../platform/http/index.js";
import { GeoPoint, Money } from "../../../../shared-kernel/index.js";
import { GetOwnStore } from "../../application/get-own-store/get-own-store.handler.js";
import { PauseStore } from "../../application/pause-store/pause-store.handler.js";
import { PublishStore } from "../../application/publish-store/publish-store.handler.js";
import { SetStoreSchedule } from "../../application/set-store-schedule/set-store-schedule.handler.js";
import { UpsertStore } from "../../application/upsert-store/upsert-store.handler.js";
import type { Store } from "../../domain/store.js";

export const toMerchantStoreResponse = (store: Store): MerchantStoreResponse => ({
  store: {
    id: store.id,
    vertical: store.vertical,
    status: store.status,
    name: store.name,
    description: store.description,
    location: { lat: store.location.lat, lng: store.location.lng },
    prepTimeMinutes: store.prepTimeMinutes,
    minimumOrder: store.minimumOrder && { cents: store.minimumOrder.cents, currency: store.minimumOrder.currency },
    schedule: [...store.schedule.slots],
    pausedUntil: store.pausedUntil?.toISOString() ?? null,
  },
});

/** El comercio de la cuenta merchant autenticada. */
@RequireRoles("merchant")
@Controller("merchant/store")
export class MerchantStoreController {
  constructor(
    private readonly getOwnStore: GetOwnStore,
    private readonly upsertStore: UpsertStore,
    private readonly setStoreSchedule: SetStoreSchedule,
    private readonly publishStore: PublishStore,
    private readonly pauseStore: PauseStore,
  ) {}

  @Get()
  async get(@CurrentPrincipal() principal: Principal): Promise<MerchantStoreResponse> {
    return toMerchantStoreResponse(unwrapOrThrow(await this.getOwnStore.execute(principal.accountId)));
  }

  /** Crea (en borrador) o actualiza el perfil. Idempotente: un comercio por cuenta. */
  @Put()
  async upsert(
    @CurrentPrincipal() principal: Principal,
    @Body(new ZodBody(upsertStoreRequestSchema)) body: UpsertStoreRequest,
  ): Promise<MerchantStoreResponse> {
    const minimumOrder = body.minimumOrderCents === null ? null : unwrapOrThrow(Money.fromCents(body.minimumOrderCents));
    const location = unwrapOrThrow(GeoPoint.create(body.location.lat, body.location.lng));
    const profile = { name: body.name, description: body.description, location, prepTimeMinutes: body.prepTimeMinutes, minimumOrder };
    return toMerchantStoreResponse(unwrapOrThrow(await this.upsertStore.execute(principal.accountId, profile)));
  }

  @Put("schedule")
  async schedule(
    @CurrentPrincipal() principal: Principal,
    @Body(new ZodBody(setScheduleRequestSchema)) body: SetScheduleRequest,
  ): Promise<MerchantStoreResponse> {
    return toMerchantStoreResponse(unwrapOrThrow(await this.setStoreSchedule.execute(principal.accountId, body.slots)));
  }

  /** Idempotente: publicar uno ya publicado responde igual (200, no crea nada). */
  @Post("publish")
  @HttpCode(200)
  async publish(@CurrentPrincipal() principal: Principal): Promise<MerchantStoreResponse> {
    return toMerchantStoreResponse(unwrapOrThrow(await this.publishStore.execute(principal.accountId)));
  }

  @Put("pause")
  async pause(
    @CurrentPrincipal() principal: Principal,
    @Body(new ZodBody(pauseStoreRequestSchema)) body: PauseStoreRequest,
  ): Promise<MerchantStoreResponse> {
    return toMerchantStoreResponse(unwrapOrThrow(await this.pauseStore.pause(principal.accountId, body.minutes)));
  }

  @Delete("pause")
  async resume(@CurrentPrincipal() principal: Principal): Promise<MerchantStoreResponse> {
    return toMerchantStoreResponse(unwrapOrThrow(await this.pauseStore.resume(principal.accountId)));
  }
}
