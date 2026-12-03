import { applyDecorators, UseGuards } from "@nestjs/common";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import type { Request } from "express";

const MINUTE = 60_000;

/** El correo del body normalizado; sin correo, cae a la IP para no compartir un solo contador. */
function emailTracker(req: Record<string, unknown>): string {
  const body = (req as unknown as Request).body as { email?: unknown } | undefined;
  return typeof body?.email === "string" ? `email:${body.email.trim().toLowerCase()}` : `ip:${String(req.ip)}`;
}

/**
 * Límites en memoria (un proceso, sin Redis por ahora: KISS). Solo aplican a las rutas con @RateLimited().
 * - ip: frena el abuso desde un mismo origen.
 * - email: frena la enumeración de cuentas y el envío repetido de correos a una misma persona.
 * Detrás de un proxy, req.ip exige configurar "trust proxy" o todo comparte la IP del proxy.
 */
export const RateLimitModule = ThrottlerModule.forRoot({
  throttlers: [
    { name: "ip", ttl: 15 * MINUTE, limit: 10 },
    { name: "email", ttl: 60 * MINUTE, limit: 5, getTracker: emailTracker },
  ],
});

/** 429 TOO_MANY_REQUESTS (con Retry-After) al pasar cualquiera de los límites. */
export const RateLimited = () => applyDecorators(UseGuards(ThrottlerGuard));
