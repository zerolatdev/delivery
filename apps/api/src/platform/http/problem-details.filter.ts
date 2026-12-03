import { randomUUID } from "node:crypto";
import { STATUS_CODES } from "node:http";
import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException, HttpStatus, Logger } from "@nestjs/common";
import type { ErrorCode, ProblemDetails } from "@delivery/shared";
import type { Request, Response } from "express";
import { DomainHttpError } from "./result-http.js";

const GENERIC_CODES: Partial<Record<number, ErrorCode>> = {
  400: "BAD_REQUEST",
  401: "UNAUTHORIZED",
  403: "FORBIDDEN",
  404: "NOT_FOUND",
  409: "CONFLICT",
  422: "UNPROCESSABLE",
  429: "TOO_MANY_REQUESTS",
  503: "SERVICE_UNAVAILABLE",
};

/**
 * Traduce toda excepción a `application/problem+json` (RFC 9457). Nunca expone mensajes internos:
 * solo los errores de dominio llevan `detail`. Los 5xx se registran completos con su requestId.
 */
@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemDetailsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    const requestId = req.requestId ?? randomUUID();

    const { status, code, detail } = this.describe(exception);
    if (status >= 500) {
      const stack = exception instanceof Error ? exception.stack : String(exception);
      this.logger.error(`${req.method} ${req.path} → ${status} [requestId=${requestId}]`, stack);
    }

    const body: ProblemDetails = {
      type: "about:blank",
      title: STATUS_CODES[status] ?? "Error",
      status,
      code,
      ...(detail === undefined ? {} : { detail }),
      requestId,
    };
    res.status(status).type("application/problem+json").json(body);
  }

  private describe(exception: unknown): { status: number; code: string; detail?: string } {
    if (exception instanceof DomainHttpError) {
      return { status: exception.status, code: exception.error.code, detail: exception.error.message };
    }
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const fallback = status >= 500 ? "INTERNAL_ERROR" : "BAD_REQUEST";
      return { status, code: GENERIC_CODES[status] ?? fallback };
    }
    return { status: HttpStatus.INTERNAL_SERVER_ERROR, code: "INTERNAL_ERROR" };
  }
}
