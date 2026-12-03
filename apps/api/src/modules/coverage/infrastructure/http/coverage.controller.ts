import { Body, Controller, Get, HttpCode, Post } from "@nestjs/common";
import {
  type DeliveryQuoteRequest,
  type DeliveryQuoteResponse,
  deliveryQuoteRequestSchema,
  type GeoPointDto,
  type ServiceAreasResponse,
} from "@delivery/shared";
import { Public } from "../../../../platform/auth/index.js";
import { unwrapOrThrow, ZodBody } from "../../../../platform/http/index.js";
import { GeoPoint } from "../../../../shared-kernel/index.js";
import { ListServiceAreas } from "../../application/list-service-areas/list-service-areas.handler.js";
import { QuoteDeliveryFee } from "../../application/quote-delivery-fee/quote-delivery-fee.handler.js";

const toPoint = (dto: GeoPointDto) => unwrapOrThrow(GeoPoint.create(dto.lat, dto.lng));

@Controller("coverage")
export class CoverageController {
  constructor(
    private readonly listServiceAreas: ListServiceAreas,
    private readonly quoteDeliveryFee: QuoteDeliveryFee,
  ) {}

  /** Zonas atendidas en GeoJSON (longitud primero), para el mapa. Pública: se muestra antes del login. */
  @Public()
  @Get("service-areas")
  async serviceAreas(): Promise<ServiceAreasResponse> {
    const areas = await this.listServiceAreas.execute();
    return {
      areas: areas.map(({ area, boundary }) => ({
        id: area.id,
        name: area.name,
        boundary: { type: "Polygon", coordinates: [boundary.map((p): [number, number] => [p.lng, p.lat])] },
      })),
    };
  }

  /** Consulta sin efectos: 200 aunque sea POST. */
  @Post("quote")
  @HttpCode(200)
  async quote(@Body(new ZodBody(deliveryQuoteRequestSchema)) body: DeliveryQuoteRequest): Promise<DeliveryQuoteResponse> {
    const quote = unwrapOrThrow(await this.quoteDeliveryFee.execute(toPoint(body.pickup), toPoint(body.dropoff)));
    return { feeCents: quote.feeCents, distanceMeters: quote.distanceMeters, serviceAreaId: quote.serviceAreaId };
  }
}
