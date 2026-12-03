import { Inject, Injectable, type LoggerService } from "@nestjs/common";
import type { Level, Logger } from "pino";
import { LOGGER } from "./tokens.js";

/** Adapta pino al LoggerService de Nest, para que los logs del framework también salgan en JSON. */
@Injectable()
export class PinoNestLogger implements LoggerService {
  constructor(@Inject(LOGGER) private readonly logger: Logger) {}

  log(message: unknown, ...params: unknown[]) {
    this.write("info", message, params);
  }
  warn(message: unknown, ...params: unknown[]) {
    this.write("warn", message, params);
  }
  debug(message: unknown, ...params: unknown[]) {
    this.write("debug", message, params);
  }
  verbose(message: unknown, ...params: unknown[]) {
    this.write("trace", message, params);
  }
  fatal(message: unknown, ...params: unknown[]) {
    this.write("fatal", message, params);
  }
  // Nest llama error(mensaje, stack, contexto) o error(mensaje, contexto).
  error(message: unknown, ...params: unknown[]) {
    const [stack, context] = params.length >= 2 ? params : [undefined, params[0]];
    this.write("error", message, [context], typeof stack === "string" ? stack : undefined);
  }

  private write(level: Level, message: unknown, params: unknown[], stack?: string) {
    const context = typeof params.at(-1) === "string" ? params.at(-1) : undefined;
    const fields = { context, ...(stack ? { stack } : {}) };
    if (message instanceof Error) this.logger[level]({ ...fields, err: message });
    else if (typeof message === "object" && message !== null) this.logger[level]({ ...fields, ...message });
    else this.logger[level](fields, String(message));
  }
}
