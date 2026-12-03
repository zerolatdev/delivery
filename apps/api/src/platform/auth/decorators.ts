import { createParamDecorator, type ExecutionContext, SetMetadata } from "@nestjs/common";
import type { Role } from "@delivery/shared";
import type { Request } from "express";
import type { Principal } from "./principal.js";

export const PUBLIC_ROUTE = "auth:public";
export const REQUIRED_ROLES = "auth:roles";

/** La ruta no exige token. Si llega uno válido, igual se resuelve el principal. */
export const Public = () => SetMetadata(PUBLIC_ROUTE, true);

/** Exige al menos uno de estos roles, aprobado. */
export const RequireRoles = (...roles: [Role, ...Role[]]) => SetMetadata(REQUIRED_ROLES, roles);

/** El principal de una ruta protegida. */
export const CurrentPrincipal = createParamDecorator((_: unknown, ctx: ExecutionContext): Principal => {
  const principal = ctx.switchToHttp().getRequest<Request>().principal;
  // Inesperado (bug de configuración), no un error de negocio: excepción.
  if (!principal) throw new Error("Ruta protegida sin principal: revisar AuthGuard");
  return principal;
});
