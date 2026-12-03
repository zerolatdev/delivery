import { Body, Controller, Get, Headers, Post } from "@nestjs/common";
import {
  type AddressDto,
  type AddressListResponse,
  type CreateAddressRequest,
  createAddressRequestSchema,
  IDEMPOTENCY_KEY_HEADER,
  idempotencyKeySchema,
} from "@delivery/shared";
import { CurrentPrincipal, type Principal, RequireRoles } from "../../../../platform/auth/index.js";
import { DomainHttpError, unwrapOrThrow } from "../../../../platform/http/index.js";
import { ZodBody } from "../../../../platform/http/index.js";
import { domainError, GeoPoint } from "../../../../shared-kernel/index.js";
import { CreateAddress } from "../../application/create-address/create-address.handler.js";
import { ListAddresses } from "../../application/list-addresses/list-addresses.handler.js";
import type { Address } from "../../domain/address.js";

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

@RequireRoles("customer")
@Controller("me/addresses")
export class AddressesController {
  constructor(
    private readonly listAddresses: ListAddresses,
    private readonly createAddress: CreateAddress,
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
}
