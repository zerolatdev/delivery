import type { OnApplicationBootstrap, OnModuleDestroy } from "@nestjs/common";
import type { PurgeOldPositions } from "../../application/purge-old-positions/purge-old-positions.handler.js";

export interface JobLogger {
  info(obj: object, msg: string): void;
  error(obj: object, msg: string): void;
}

const DAY_MS = 86_400_000;

/** Una pasada al arrancar y luego una al día. Un solo proceso en el MVP; borrar dos veces no daña. */
export class PositionRetentionJob implements OnApplicationBootstrap, OnModuleDestroy {
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly purge: PurgeOldPositions,
    private readonly logger: JobLogger,
    private readonly enabled: boolean,
  ) {}

  onApplicationBootstrap(): void {
    if (!this.enabled) return;
    void this.tick();
    this.timer = setInterval(() => void this.tick(), DAY_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async tick(): Promise<void> {
    try {
      const deleted = await this.purge.runOnce(new Date());
      if (deleted > 0) this.logger.info({ deleted }, "dispatch: ubicaciones antiguas borradas");
    } catch (error) {
      this.logger.error({ err: error instanceof Error ? error.message : "desconocido" }, "dispatch: falló el borrado de ubicaciones");
    }
  }
}
