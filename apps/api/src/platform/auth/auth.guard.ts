import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Role } from "@delivery/shared";
import type { Request } from "express";
import { DomainHttpError } from "../http/index.js";
import { PUBLIC_ROUTE, REQUIRED_ROLES } from "./decorators.js";
import { type Principal, PRINCIPAL_RESOLVER, type PrincipalResolver } from "./principal.js";

declare module "express" {
  interface Request {
    principal?: Principal;
  }
}

const BEARER = /^Bearer\s+(\S+)$/i;

/**
 * Guard global, denegar por defecto: toda ruta exige un token válido salvo las `@Public()`.
 * Olvidar el decorador deja la ruta cerrada, no abierta. Todo motivo de rechazo da el mismo 401.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(PRINCIPAL_RESOLVER) private readonly resolver: PrincipalResolver,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const targets = [ctx.getHandler(), ctx.getClass()];
    const isPublic = this.reflector.getAllAndOverride<boolean>(PUBLIC_ROUTE, targets) ?? false;
    const required = this.reflector.getAllAndOverride<Role[]>(REQUIRED_ROLES, targets) ?? [];
    const req = ctx.switchToHttp().getRequest<Request>();

    const principal = await this.resolve(req.header("authorization"), isPublic);
    if (principal) req.principal = principal;

    if (!principal && (!isPublic || required.length > 0)) throw new UnauthorizedException();
    if (principal && required.length > 0 && !required.some((role) => principal.roles.has(role))) {
      throw new ForbiddenException();
    }
    return true;
  }

  private async resolve(header: string | undefined, isPublic: boolean): Promise<Principal | null> {
    const token = header?.match(BEARER)?.[1];
    if (!token) return null;
    const result = await this.resolver.resolve(token);
    if (result.ok) return result.value;
    // Proveedor caído: una ruta pública sigue como anónima; una protegida responde 503, no 401.
    if (isPublic) return null;
    throw new DomainHttpError(result.error);
  }
}
