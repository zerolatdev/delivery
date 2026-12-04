import { Module } from "@nestjs/common";
import { DbExecutor } from "../../platform/db/index.js";
import { DeletePushDevicesOnAccountDeleted } from "./delete-push-devices.subscriber.js";
import { PUSH_SENDER, type PushSender } from "./domain/ports/push-sender.js";
import { ConsolePushSender } from "./infrastructure/console-push.sender.js";
import { NotificationDispatcher } from "./notification-dispatcher.js";
import { PushDevicesController } from "./push-devices.controller.js";
import { PushDevicesService } from "./push-devices.service.js";

/** Suscriptores de eventos de notifications; app.module.ts los pasa al relay del outbox. */
export const NOTIFICATIONS_SUBSCRIBERS = Symbol("NOTIFICATIONS_SUBSCRIBERS");
/** Fuentes de la exportación de datos personales; app.module.ts las pasa a PrivacyModule. */
export const NOTIFICATIONS_DATA_SOURCES = Symbol("NOTIFICATIONS_DATA_SOURCES");

@Module({
  controllers: [PushDevicesController],
  providers: [
    PushDevicesService,
    // El adaptador de Expo (D12) llega en el siguiente PR; mientras tanto los avisos van al log.
    { provide: PUSH_SENDER, useClass: ConsolePushSender },
    {
      provide: NOTIFICATIONS_SUBSCRIBERS,
      inject: [DbExecutor, PushDevicesService, PUSH_SENDER],
      useFactory: (executor: DbExecutor, devices: PushDevicesService, sender: PushSender) => [
        new DeletePushDevicesOnAccountDeleted(devices),
        new NotificationDispatcher(executor, devices, sender),
      ],
    },
    { provide: NOTIFICATIONS_DATA_SOURCES, inject: [PushDevicesService], useFactory: (devices: PushDevicesService) => [devices] },
  ],
  exports: [NOTIFICATIONS_SUBSCRIBERS, NOTIFICATIONS_DATA_SOURCES],
})
export class NotificationsModule {}
