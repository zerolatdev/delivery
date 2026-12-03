import { Inject, Injectable, type NestMiddleware } from "@nestjs/common";
import type { NextFunction, Request, Response } from "express";
import type { Logger } from "pino";
import { LOGGER } from "./tokens.js";

/** Una línea por request al terminar. Sin query string, headers ni cuerpo: pueden traer datos personales. */
@Injectable()
export class RequestLogMiddleware implements NestMiddleware {
  constructor(@Inject(LOGGER) private readonly logger: Logger) {}

  use(req: Request, res: Response, next: NextFunction): void {
    const start = performance.now();
    res.on("finish", () => {
      this.logger.info(
        {
          requestId: req.requestId,
          method: req.method,
          path: req.originalUrl.split("?")[0],
          status: res.statusCode,
          durationMs: Math.round(performance.now() - start),
        },
        "request completed",
      );
    });
    next();
  }
}
