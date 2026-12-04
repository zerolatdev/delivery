import { Module } from "@nestjs/common";
import { DeletePushDevicesOnAccountDeleted } from "./delete-push-devices.subscriber.js";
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
    {
      provide: NOTIFICATIONS_SUBSCRIBERS,
      inject: [PushDevicesService],
      useFactory: (devices: PushDevicesService) => [new DeletePushDevicesOnAccountDeleted(devices)],
    },
    { provide: NOTIFICATIONS_DATA_SOURCES, inject: [PushDevicesService], useFactory: (devices: PushDevicesService) => [devices] },
  ],
  exports: [NOTIFICATIONS_SUBSCRIBERS, NOTIFICATIONS_DATA_SOURCES],
})
export class NotificationsModule {}
