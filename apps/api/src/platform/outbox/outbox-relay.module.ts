import {
  type DynamicModule,
  Inject,
  type InjectionToken,
  Module,
  type ModuleMetadata,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from "@nestjs/common";
import { ENV } from "../config/config.module.js";
import type { Env } from "../config/env.js";
import { DbExecutor, UNIT_OF_WORK, type UnitOfWork } from "../db/index.js";
import { LOGGER } from "../logger/index.js";
import { EVENT_SUBSCRIBERS, type EventSubscriber } from "./event-subscriber.js";
import { FailedEvents } from "./failed-events.js";
import { FailedEventsController } from "./failed-events.controller.js";
import { DEFAULT_RELAY_CONFIG, OutboxRelay, type RelayLogger } from "./outbox-relay.js";
import { OutboxRetention } from "./outbox-retention.js";

const PURGE_INTERVAL_MS = 60 * 60 * 1000;

export interface OutboxRelayOptions {
  /** Módulos que exportan los suscriptores (la composición ocurre en app.module.ts). */
  readonly imports?: ModuleMetadata["imports"];
  /** Tokens de un suscriptor o de una lista de suscriptores, sin ModuleRef.get(). */
  readonly subscribers: readonly InjectionToken[];
}

@Module({})
export class OutboxRelayModule implements OnApplicationBootstrap, OnModuleDestroy {
  private purgeTimer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly relay: OutboxRelay,
    private readonly retention: OutboxRetention,
    @Inject(ENV) private readonly env: Env,
    @Inject(LOGGER) private readonly logger: RelayLogger,
  ) {}

  static forRoot(options: OutboxRelayOptions): DynamicModule {
    return {
      module: OutboxRelayModule,
      imports: options.imports ?? [],
      controllers: [FailedEventsController],
      providers: [
        {
          provide: EVENT_SUBSCRIBERS,
          inject: [...options.subscribers],
          useFactory: (...subscribers: (EventSubscriber | EventSubscriber[])[]) => subscribers.flat(),
        },
        {
          provide: FailedEvents,
          inject: [DbExecutor],
          useFactory: (executor: DbExecutor) => new FailedEvents(executor, () => new Date()),
        },
        {
          provide: OutboxRetention,
          inject: [ENV, DbExecutor],
          useFactory: (env: Env, executor: DbExecutor) => new OutboxRetention(executor, env.OUTBOX_RETENTION_DAYS, () => new Date()),
        },
        {
          provide: OutboxRelay,
          inject: [ENV, DbExecutor, UNIT_OF_WORK, EVENT_SUBSCRIBERS, LOGGER],
          useFactory: (env: Env, executor: DbExecutor, uow: UnitOfWork, subscribers: EventSubscriber[], logger: RelayLogger) =>
            new OutboxRelay({
              executor,
              uow,
              subscribers,
              logger,
              now: () => new Date(),
              config: {
                ...DEFAULT_RELAY_CONFIG,
                pollIntervalMs: env.OUTBOX_POLL_INTERVAL_MS,
                batchSize: env.OUTBOX_BATCH_SIZE,
                maxAttempts: env.OUTBOX_MAX_ATTEMPTS,
              },
            }),
        },
      ],
      exports: [OutboxRelay, OutboxRetention],
    };
  }

  onApplicationBootstrap(): void {
    if (!(this.env.OUTBOX_RELAY_ENABLED ?? this.env.NODE_ENV !== "test")) return;
    this.relay.start();
    const purge = () =>
      void this.retention.purgeOnce().catch((error: unknown) =>
        this.logger.error({ err: error instanceof Error ? error.message : "desconocido" }, "outbox: falló la purga"),
      );
    purge();
    this.purgeTimer = setInterval(purge, PURGE_INTERVAL_MS);
    this.purgeTimer.unref();
  }

  async onModuleDestroy(): Promise<void> {
    if (this.purgeTimer) clearInterval(this.purgeTimer);
    await this.relay.stop();
  }
}
