import { randomUUID } from "node:crypto";
import { Injectable, type NestMiddleware } from "@nestjs/common";
import type { NextFunction, Request, Response } from "express";
import { runWithRequestId } from "../logger/index.js";

export const REQUEST_ID_HEADER = "x-request-id";

// Se acepta el id del cliente solo si es corto y sin caracteres raros: termina en logs y respuestas.
const VALID_REQUEST_ID = /^[A-Za-z0-9._-]{8,64}$/;

declare module "express" {
  interface Request {
    requestId?: string;
  }
}

/** Asigna un id de correlación a cada request, lo devuelve en `X-Request-Id` y lo deja en el contexto async. */
@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction): void {
    const incoming = req.header(REQUEST_ID_HEADER);
    req.requestId = incoming && VALID_REQUEST_ID.test(incoming) ? incoming : randomUUID();
    res.setHeader(REQUEST_ID_HEADER, req.requestId);
    // El resto de la request corre dentro de este contexto: los logs llevan el requestId.
    runWithRequestId(req.requestId, next);
  }
}
