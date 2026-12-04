import type { OnApplicationBootstrap, OnModuleDestroy } from "@nestjs/common";
import type { ExpireUnansweredOrders } from "../../application/expire-unanswered-orders/expire-unanswered-orders.handler.js";

export interface PollerLogger {
  error(obj: object, msg: string): void;
}

/** Revisa plazos vencidos cada `intervalMs`. Un solo proceso en el MVP; la concurrencia la cubre `seq`. */
export class OrderDeadlinesPoller implements OnApplicationBootstrap, OnModuleDestroy {
  private timer: ReturnType<typeof setInterval> | null = null;
  private running = false;

  constructor(
    private readonly expire: ExpireUnansweredOrders,
    private readonly logger: PollerLogger,
    private readonly intervalMs: number,
    private readonly enabled: boolean,
  ) {}

  onApplicationBootstrap(): void {
    if (!this.enabled) return;
    this.timer = setInterval(() => void this.tick(), this.intervalMs);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /** Sin pasadas solapadas: si la anterior no terminó, se salta esta. */
  async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      await this.expire.runOnce();
    } catch (error) {
      this.logger.error({ err: error instanceof Error ? error.message : "desconocido" }, "orders: falló la revisión de plazos");
    } finally {
      this.running = false;
    }
  }
}
