import { applyDecorators, UseGuards } from "@nestjs/common";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import type { Request } from "express";

const MINUTE = 60_000;

/**
 * Correo normalizado + IP. Solo por correo, un tercero podría agotar el cupo de otra persona y
 * bloquearle el registro; con la IP incluida, cada origen solo consume su propio cupo.
 */
function emailTracker(req: Record<string, unknown>): string {
  const body = (req as unknown as Request).body as { email?: unknown } | undefined;
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  return `email:${email}|ip:${String(req.ip)}`;
}

/**
 * Límites en memoria (un proceso, sin Redis por ahora: KISS). Solo aplican a las rutas con @RateLimited().
 * - ip: frena el abuso desde un mismo origen.
 * - email: más estricto para intentos repetidos sobre un mismo correo desde un mismo origen.
 * Producción detrás de un proxy: configurar "trust proxy" con el número exacto de saltos o los rangos
 * del proxy, nunca `true` (el cliente podría falsificar X-Forwarded-For). Sin eso, todos comparten la IP del proxy.
 */
export const RateLimitModule = ThrottlerModule.forRoot({
  throttlers: [
    { name: "ip", ttl: 15 * MINUTE, limit: 10 },
    { name: "email", ttl: 60 * MINUTE, limit: 5, getTracker: emailTracker },
  ],
});

/** 429 TOO_MANY_REQUESTS (con Retry-After) al pasar cualquiera de los límites. */
export const RateLimited = () => applyDecorators(UseGuards(ThrottlerGuard));
