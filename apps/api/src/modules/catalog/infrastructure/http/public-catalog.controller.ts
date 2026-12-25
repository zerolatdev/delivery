import { Controller, Get, Param, Query, Req, Res } from "@nestjs/common";
import { type StoreListResponse, storeListQuerySchema, type StoreMenuResponse } from "@delivery/shared";
import type { Request, Response } from "express";
import { z } from "zod";
import { Public } from "../../../../platform/auth/index.js";
import { DomainHttpError, unwrapOrThrow, ZodBody } from "../../../../platform/http/index.js";
import { GeoPoint } from "../../../../shared-kernel/index.js";
import { GetStoreMenu } from "../../application/get-store-menu/get-store-menu.handler.js";
import { ListStores } from "../../application/list-stores/list-stores.handler.js";
import { type StoreId, storeNotFound } from "../../domain/store.js";
import { menuEtag } from "./menu-etag.js";
import { toMenuResponse, toStoreSummary } from "./menu.presenter.js";

/** Lo que ve el cliente. Público: se puede mirar el menú antes de iniciar sesión. */
@Public()
@Controller("stores")
export class PublicCatalogController {
  constructor(
    private readonly listStores: ListStores,
    private readonly getStoreMenu: GetStoreMenu,
  ) {}

  /** `?lat=&lng=` del punto de entrega, para calcular la tarifa de envío de cada comercio. */
  @Get()
  async list(@Query(new ZodBody(storeListQuerySchema)) query: { lat: number; lng: number }): Promise<StoreListResponse> {
    const point = unwrapOrThrow(GeoPoint.create(query.lat, query.lng));
    const now = new Date();
    const listed = await this.listStores.execute(point);
    return { stores: listed.map(({ store, deliveryFeeCents }) => toStoreSummary(store, now, deliveryFeeCents)) };
  }

  /** Con `If-None-Match` vigente responde 304 sin leer categorías ni productos. */
  @Get(":id/menu")
  async menu(
    @Param("id") id: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StoreMenuResponse | undefined> {
    if (!z.uuid().safeParse(id).success) throw new DomainHttpError(storeNotFound());
    const now = new Date();
    const head = unwrapOrThrow(await this.getStoreMenu.head(id.toLowerCase() as StoreId));
    // no-cache: se puede guardar, pero hay que preguntar siempre si sigue vigente.
    res.set({ ETag: menuEtag(head, now), "Cache-Control": "no-cache" });
    if (req.fresh) {
      res.status(304);
      return undefined;
    }
    return toMenuResponse(await this.getStoreMenu.load(head), now, true);
  }
}
