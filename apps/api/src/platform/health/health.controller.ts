import { Controller, Get, HttpStatus, Res } from "@nestjs/common";
import type { HealthResponse } from "@delivery/shared";
import type { Response } from "express";
import { Public } from "../auth/index.js";
import { HealthService } from "./health.service.js";

@Public()
@Controller("health")
export class HealthController {
  constructor(private readonly health: HealthService) {}

  // Con la base caída responde 503 con el mismo HealthResponse (no problem+json):
  // la app lo lee como dato "servicio con problemas", no como error.
  @Get()
  async get(@Res({ passthrough: true }) res: Response): Promise<HealthResponse> {
    const result = await this.health.check();
    if (result.database === "down") res.status(HttpStatus.SERVICE_UNAVAILABLE);
    return result;
  }
}
