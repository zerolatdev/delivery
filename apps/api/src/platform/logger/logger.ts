import { type DestinationStream, type Level, type Logger, pino } from "pino";
import { REDACT_PATHS } from "./redact.js";
import { currentRequestId } from "./request-context.js";

export type LogLevel = Level | "silent";

/** Logger JSON a stdout (o al destino dado). Cada línea lleva el requestId de la request en curso. */
export function createLogger(level: LogLevel, destination?: DestinationStream): Logger {
  return pino(
    {
      level,
      timestamp: pino.stdTimeFunctions.isoTime,
      redact: { paths: REDACT_PATHS, censor: "[REDACTED]" },
      mixin: () => {
        const requestId = currentRequestId();
        return requestId ? { requestId } : {};
      },
    },
    destination ?? pino.destination(1),
  );
}
