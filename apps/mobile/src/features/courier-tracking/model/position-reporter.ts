import type { PositionBatchRequest, PositionFixDto } from "@delivery/shared";
import { ApiError } from "@/shared/api-client/errors";
import type { GeoFix } from "@/shared/lib/location/location-provider";

/** Máximo por petición (límite del contrato). */
const BATCH_SIZE = 50;
/** ~50 min sin señal a una lectura cada 15 s. Solo en memoria: al cerrar la app no queda rastro (LOPDP). */
export const MAX_BUFFERED = 200;

export interface PositionReporterDeps {
  read: () => Promise<GeoFix | null>;
  send: (batch: PositionBatchRequest) => Promise<void>;
}

/** Lee la ubicación y la envía por lotes; sin señal acumula y reenvía después (repetir no duplica en el servidor). */
export function createPositionReporter({ read, send }: PositionReporterDeps): { tick(): Promise<void> } {
  let buffer: PositionFixDto[] = [];
  let lastRecordedAt: number | null = null;
  let busy = false;

  function keep(fix: GeoFix | null): void {
    // Sin precisión conocida el servidor no puede juzgar si el punto sirve.
    if (!fix || fix.accuracyM === null || fix.recordedAt === lastRecordedAt) return;
    lastRecordedAt = fix.recordedAt;
    buffer.push({ lat: fix.latitude, lng: fix.longitude, accuracyM: fix.accuracyM, recordedAt: new Date(fix.recordedAt).toISOString() });
    buffer = buffer.slice(-MAX_BUFFERED);
  }

  async function flush(): Promise<void> {
    while (buffer.length > 0) {
      const batch = buffer.slice(0, BATCH_SIZE);
      try {
        await send({ fixes: batch });
      } catch (error) {
        const rejected = error instanceof ApiError && !error.transient && error.status !== 401;
        if (!rejected) return; // sin señal: se queda para el próximo turno
      }
      // Enviado, o rechazado para siempre (ya no hay entrega): no se conserva.
      buffer = buffer.slice(batch.length);
    }
  }

  return {
    async tick() {
      if (busy) return;
      busy = true;
      try {
        keep(await read());
        await flush();
      } finally {
        busy = false;
      }
    },
  };
}
