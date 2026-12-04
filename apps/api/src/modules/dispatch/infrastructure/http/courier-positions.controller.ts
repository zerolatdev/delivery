import { Body, Controller, HttpCode, Post } from "@nestjs/common";
import { type PositionBatchRequest, type PositionBatchResponse, positionBatchRequestSchema } from "@delivery/shared";
import { CurrentPrincipal, type Principal, RequireRoles } from "../../../../platform/auth/index.js";
import { DomainHttpError, unwrapOrThrow, ZodBody } from "../../../../platform/http/index.js";
import { GeoPoint } from "../../../../shared-kernel/index.js";
import { RecordPositions } from "../../application/record-positions/record-positions.handler.js";
import type { PositionFix } from "../../domain/tracking/position-fix.js";

@RequireRoles("courier")
@Controller("courier/me/positions")
export class CourierPositionsController {
  constructor(private readonly record: RecordPositions) {}

  /** Lote de lecturas del GPS; reenviarlo no duplica. Solo con una entrega en curso (D13). */
  @Post()
  @HttpCode(200)
  async ingest(
    @CurrentPrincipal() principal: Principal,
    @Body(new ZodBody(positionBatchRequestSchema)) body: PositionBatchRequest,
  ): Promise<PositionBatchResponse> {
    const fixes: PositionFix[] = body.fixes.map((f) => {
      const point = GeoPoint.create(f.lat, f.lng);
      // El esquema Zod ya acota lat/lng: un fallo aquí sería un bug.
      if (!point.ok) throw new DomainHttpError(point.error);
      return {
        point: point.value,
        accuracyM: f.accuracyM,
        recordedAt: new Date(f.recordedAt),
        speedMps: f.speedMps ?? null,
        headingDeg: f.headingDeg ?? null,
      };
    });
    return unwrapOrThrow(await this.record.execute(principal.accountId, fixes, new Date()));
  }
}
