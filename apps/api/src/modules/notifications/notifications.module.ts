import { Module } from "@nestjs/common";
import { ENV, type Env } from "../../platform/config/index.js";
import { DbExecutor } from "../../platform/db/index.js";
import { DISPATCH_API, type DispatchApi, DispatchModule } from "../dispatch/index.js";
import { DeletePushDevicesOnAccountDeleted } from "./delete-push-devices.subscriber.js";
import { PUSH_SENDER, type PushSender } from "./domain/ports/push-sender.js";
import { RECIPIENT_DIRECTORY, type RecipientDirectory } from "./domain/ports/recipient-directory.js";
import { DispatchApiRecipientDirectory } from "./infrastructure/dispatch-api.recipient-directory.js";
import { ConsolePushSender } from "./infrastructure/console-push.sender.js";
import { ExpoPushSender } from "./infrastructure/expo-push.sender.js";
import { NotificationDispatcher } from "./notification-dispatcher.js";
import { PushDevicesController } from "./push-devices.controller.js";
import { PushDevicesService } from "./push-devices.service.js";

/** Suscriptores de eventos de notifications; app.module.ts los pasa al relay del outbox. */
export const NOTIFICATIONS_SUBSCRIBERS = Symbol("NOTIFICATIONS_SUBSCRIBERS");
/** Fuentes de la exportación de datos personales; app.module.ts las pasa a PrivacyModule. */
export const NOTIFICATIONS_DATA_SOURCES = Symbol("NOTIFICATIONS_DATA_SOURCES");

@Module({
  imports: [DispatchModule],
  controllers: [PushDevicesController],
  providers: [
    PushDevicesService,
    {
      provide: PUSH_SENDER,
      inject: [ENV],
      useFactory: (env: Env): PushSender =>
        env.PUSH_PROVIDER === "expo" ? new ExpoPushSender(env.EXPO_ACCESS_TOKEN) : new ConsolePushSender(),
    },
    { provide: RECIPIENT_DIRECTORY, inject: [DISPATCH_API], useFactory: (dispatch: DispatchApi) => new DispatchApiRecipientDirectory(dispatch) },
    {
      provide: NOTIFICATIONS_SUBSCRIBERS,
      inject: [DbExecutor, PushDevicesService, PUSH_SENDER, RECIPIENT_DIRECTORY],
      useFactory: (executor: DbExecutor, devices: PushDevicesService, sender: PushSender, directory: RecipientDirectory) => [
        new DeletePushDevicesOnAccountDeleted(devices),
        new NotificationDispatcher(executor, devices, sender, directory),
      ],
    },
    { provide: NOTIFICATIONS_DATA_SOURCES, inject: [PushDevicesService], useFactory: (devices: PushDevicesService) => [devices] },
  ],
  exports: [NOTIFICATIONS_SUBSCRIBERS, NOTIFICATIONS_DATA_SOURCES],
})
export class NotificationsModule {}
