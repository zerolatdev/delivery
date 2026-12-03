import { Body, Controller, Delete, Get, Headers, HttpCode, Param, Patch, Post, Put } from "@nestjs/common";
import {
  type AddressDto,
  type AddressListResponse,
  type CreateAddressRequest,
  createAddressRequestSchema,
  IDEMPOTENCY_KEY_HEADER,
  idempotencyKeySchema,
  type UpdateAddressRequest,
  updateAddressRequestSchema,
} from "@delivery/shared";
import { z } from "zod";
import { CurrentPrincipal, type Principal, RequireRoles } from "../../../../platform/auth/index.js";
import { DomainHttpError, unwrapOrThrow } from "../../../../platform/http/index.js";
import { ZodBody } from "../../../../platform/http/index.js";
import { domainError, GeoPoint } from "../../../../shared-kernel/index.js";
import { CreateAddress } from "../../application/create-address/create-address.handler.js";
import { DeleteAddress } from "../../application/delete-address/delete-address.handler.js";
import { ListAddresses } from "../../application/list-addresses/list-addresses.handler.js";
import { SetDefaultAddress } from "../../application/set-default-address/set-default-address.handler.js";
import { UpdateAddress } from "../../application/update-address/update-address.handler.js";
import type { Address, AddressFields, AddressId } from "../../domain/address.js";

export const toAddressDto = (address: Address, inServiceArea: boolean): AddressDto => ({
  id: address.id,
  label: address.label,
  location: { lat: address.location.lat, lng: address.location.lng },
  reference: address.reference,
  street: address.street,
  neighborhood: address.neighborhood,
  isDefault: address.isDefault,
  inServiceArea,
});

function idempotencyKey(raw: string | undefined): string {
  const parsed = idempotencyKeySchema.safeParse(raw);
  if (parsed.success) return parsed.data;
  throw new DomainHttpError(domainError("invalid", "VALIDATION_FAILED", `Falta o es inválida la cabecera ${IDEMPOTENCY_KEY_HEADER}`));
}

/** Un id mal formado responde igual que uno inexistente. */
function addressId(raw: string): AddressId {
  if (z.uuid().safeParse(raw).success) return raw.toLowerCase() as AddressId;
  throw new DomainHttpError(domainError("not_found", "NOT_FOUND", "Dirección no encontrada"));
}

function toChanges(body: UpdateAddressRequest): Partial<AddressFields> {
  const { location, ...rest } = body;
  return location ? { ...rest, location: unwrapOrThrow(GeoPoint.create(location.lat, location.lng)) } : rest;
}

@RequireRoles("customer")
@Controller("me/addresses")
export class AddressesController {
  constructor(
    private readonly listAddresses: ListAddresses,
    private readonly createAddress: CreateAddress,
    private readonly updateAddress: UpdateAddress,
    private readonly setDefaultAddress: SetDefaultAddress,
    private readonly deleteAddress: DeleteAddress,
  ) {}

  @Get()
  async list(@CurrentPrincipal() principal: Principal): Promise<AddressListResponse> {
    const items = await this.listAddresses.execute(principal.accountId);
    return { addresses: items.map(({ address, inServiceArea }) => toAddressDto(address, inServiceArea)) };
  }

  /** Idempotente por Idempotency-Key: el reintento con el mismo cuerpo devuelve la misma dirección (201). */
  @Post()
  async create(
    @CurrentPrincipal() principal: Principal,
    @Headers(IDEMPOTENCY_KEY_HEADER.toLowerCase()) key: string | undefined,
    @Body(new ZodBody(createAddressRequestSchema)) body: CreateAddressRequest,
  ): Promise<{ address: AddressDto }> {
    const location = unwrapOrThrow(GeoPoint.create(body.location.lat, body.location.lng));
    const address = unwrapOrThrow(
      await this.createAddress.execute(principal.accountId, idempotencyKey(key), { ...body, location }),
    );
    // Se creó o ya existía con esta clave: en ambos casos se validó la cobertura al crearla.
    return { address: toAddressDto(address, true) };
  }

  @Patch(":id")
  async update(
    @CurrentPrincipal() principal: Principal,
    @Param("id") id: string,
    @Body(new ZodBody(updateAddressRequestSchema)) body: UpdateAddressRequest,
  ): Promise<{ address: AddressDto }> {
    const { address, inServiceArea } = unwrapOrThrow(
      await this.updateAddress.execute(principal.accountId, addressId(id), toChanges(body)),
    );
    return { address: toAddressDto(address, inServiceArea) };
  }

  /** Idempotente: marcar la que ya es predeterminada responde igual. */
  @Put(":id/default")
  @HttpCode(204)
  async setDefault(@CurrentPrincipal() principal: Principal, @Param("id") id: string): Promise<void> {
    unwrapOrThrow(await this.setDefaultAddress.execute(principal.accountId, addressId(id)));
  }

  /** Idempotente: borrar una ya borrada (o ajena) también responde 204, sin revelar si existe. */
  @Delete(":id")
  @HttpCode(204)
  async remove(@CurrentPrincipal() principal: Principal, @Param("id") id: string): Promise<void> {
    if (!z.uuid().safeParse(id).success) return;
    unwrapOrThrow(await this.deleteAddress.execute(principal.accountId, id.toLowerCase() as AddressId));
  }
}
