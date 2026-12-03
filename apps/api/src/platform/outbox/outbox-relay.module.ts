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
import { DEFAULT_RELAY_CONFIG, OutboxRelay, type RelayLogger } from "./outbox-relay.js";

export interface OutboxRelayOptions {
  /** Módulos que exportan los suscriptores (la composición ocurre en app.module.ts). */
  readonly imports?: ModuleMetadata["imports"];
  /** Tokens de un suscriptor o de una lista de suscriptores, sin ModuleRef.get(). */
  readonly subscribers: readonly InjectionToken[];
}

@Module({})
export class OutboxRelayModule implements OnApplicationBootstrap, OnModuleDestroy {
  constructor(
    private readonly relay: OutboxRelay,
    @Inject(ENV) private readonly env: Env,
  ) {}

  static forRoot(options: OutboxRelayOptions): DynamicModule {
    return {
      module: OutboxRelayModule,
      imports: options.imports ?? [],
      providers: [
        {
          provide: EVENT_SUBSCRIBERS,
          inject: [...options.subscribers],
          useFactory: (...subscribers: (EventSubscriber | EventSubscriber[])[]) => subscribers.flat(),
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
      exports: [OutboxRelay],
    };
  }

  onApplicationBootstrap(): void {
    if (this.env.OUTBOX_RELAY_ENABLED ?? this.env.NODE_ENV !== "test") this.relay.start();
  }

  async onModuleDestroy(): Promise<void> {
    await this.relay.stop();
  }
}
