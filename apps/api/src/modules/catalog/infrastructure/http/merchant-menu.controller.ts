import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Put } from "@nestjs/common";
import {
  type SetAvailabilityRequest,
  setAvailabilityRequestSchema,
  type StoreMenuResponse,
  type UpsertCategoryRequest,
  upsertCategoryRequestSchema,
  type UpsertProductRequest,
  upsertProductRequestSchema,
} from "@delivery/shared";
import { z } from "zod";
import { CurrentPrincipal, type Principal, RequireRoles } from "../../../../platform/auth/index.js";
import { DomainHttpError, unwrapOrThrow, ZodBody } from "../../../../platform/http/index.js";
import { domainError, Money } from "../../../../shared-kernel/index.js";
import { ArchiveProduct } from "../../application/archive-product/archive-product.handler.js";
import { GetOwnMenu } from "../../application/get-own-menu/get-own-menu.handler.js";
import { SetProductAvailability } from "../../application/set-product-availability/set-product-availability.handler.js";
import { UpsertCategory } from "../../application/upsert-category/upsert-category.handler.js";
import { type ProductFields, UpsertProduct } from "../../application/upsert-product/upsert-product.handler.js";
import type { CategoryId } from "../../domain/menu-category.js";
import type { OptionGroupId, OptionId, ProductId } from "../../domain/product.js";
import { toMenuResponse } from "./menu.presenter.js";

/** Un id mal formado responde igual que uno inexistente. */
function uuidParam<T extends string>(raw: string): T {
  if (z.uuid().safeParse(raw).success) return raw.toLowerCase() as T;
  throw new DomainHttpError(domainError("not_found", "NOT_FOUND", "No encontrado"));
}

const money = (cents: number) => unwrapOrThrow(Money.fromCents(cents));

function toProductFields(body: UpsertProductRequest): ProductFields {
  return {
    categoryId: body.categoryId.toLowerCase() as CategoryId,
    name: body.name,
    description: body.description,
    price: money(body.priceCents),
    attributes: body.attributes,
    sortOrder: body.sortOrder,
    optionGroups: body.optionGroups.map((g) => ({
      id: g.id.toLowerCase() as OptionGroupId,
      name: g.name,
      minSelect: g.minSelect,
      maxSelect: g.maxSelect,
      options: g.options.map((o) => ({ id: o.id.toLowerCase() as OptionId, name: o.name, priceDelta: money(o.priceDeltaCents), available: o.available })),
    })),
  };
}

/** Menú del comercio de la cuenta merchant autenticada. Todas las escrituras son idempotentes. */
@RequireRoles("merchant")
@Controller("merchant")
export class MerchantMenuController {
  constructor(
    private readonly getOwnMenu: GetOwnMenu,
    private readonly upsertCategory: UpsertCategory,
    private readonly upsertProduct: UpsertProduct,
    private readonly setProductAvailability: SetProductAvailability,
    private readonly archiveProduct: ArchiveProduct,
  ) {}

  /** Incluye categorías ocultas y productos agotados. */
  @Get("menu")
  async menu(@CurrentPrincipal() principal: Principal): Promise<StoreMenuResponse> {
    return toMenuResponse(unwrapOrThrow(await this.getOwnMenu.execute(principal.accountId)), new Date(), false);
  }

  /** Las escrituras responden 204: la app vuelve a pedir el menú (y su nueva versión). */
  @Put("categories/:id")
  @HttpCode(204)
  async putCategory(
    @CurrentPrincipal() principal: Principal,
    @Param("id") id: string,
    @Body(new ZodBody(upsertCategoryRequestSchema)) body: UpsertCategoryRequest,
  ): Promise<void> {
    unwrapOrThrow(await this.upsertCategory.execute(principal.accountId, uuidParam<CategoryId>(id), body));
  }

  @Put("products/:id")
  @HttpCode(204)
  async putProduct(
    @CurrentPrincipal() principal: Principal,
    @Param("id") id: string,
    @Body(new ZodBody(upsertProductRequestSchema)) body: UpsertProductRequest,
  ): Promise<void> {
    unwrapOrThrow(await this.upsertProduct.execute(principal.accountId, uuidParam<ProductId>(id), toProductFields(body)));
  }

  @Patch("products/:id/availability")
  @HttpCode(204)
  async availability(
    @CurrentPrincipal() principal: Principal,
    @Param("id") id: string,
    @Body(new ZodBody(setAvailabilityRequestSchema)) body: SetAvailabilityRequest,
  ): Promise<void> {
    unwrapOrThrow(await this.setProductAvailability.execute(principal.accountId, uuidParam<ProductId>(id), body.available));
  }

  /** Archiva (no borra). Idempotente: uno ya archivado, ajeno o inexistente también responde 204. */
  @Delete("products/:id")
  @HttpCode(204)
  async archive(@CurrentPrincipal() principal: Principal, @Param("id") id: string): Promise<void> {
    if (!z.uuid().safeParse(id).success) return;
    unwrapOrThrow(await this.archiveProduct.execute(principal.accountId, id.toLowerCase() as ProductId));
  }
}
