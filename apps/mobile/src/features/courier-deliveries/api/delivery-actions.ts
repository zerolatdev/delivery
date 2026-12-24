import {
  type ConfirmDeliveryRequest,
  courierDeliveryResponseSchema,
  IDEMPOTENCY_KEY_HEADER,
  type ReportDeliveryFailureRequest,
} from "@delivery/shared";
import { type QueryClient, useMutation, useQueryClient } from "@tanstack/react-query";
import type { HttpClient } from "@/shared/api-client/http";
import type { OutboxHandler } from "@/shared/lib/outbox/outbox";
import { useAppServices } from "@/shared/lib/services";
import { DELIVER, FAILURE, PICKUP } from "../model/delivery-step";
import { setClosing, storeMyDelivery } from "./deliveries";

const PATHS = { [PICKUP]: "pickup", [DELIVER]: "deliver", [FAILURE]: "failure" };

/** Cómo llegan al servidor los hechos del repartidor. Se registran al crear los servicios de la app. */
export function courierOutboxHandlers(http: HttpClient, queryClient: QueryClient): OutboxHandler[] {
  return Object.entries(PATHS).map(([kind, path]) => ({
    kind,
    async send(payload, idempotencyKey, deliveryId) {
      const { delivery } = await http.request(`/v1/courier/deliveries/${deliveryId}/${path}`, {
        method: "POST",
        body: payload ?? undefined,
        schema: courierDeliveryResponseSchema,
        auth: true,
        headers: { [IDEMPOTENCY_KEY_HEADER]: idempotencyKey },
      });
      // Antes de salir de la cola: la pantalla no vuelve por un instante al paso anterior.
      await storeMyDelivery(queryClient, delivery);
    },
  }));
}

export type DeliveryFact =
  | { kind: typeof PICKUP; body?: undefined }
  | { kind: typeof DELIVER; body: ConfirmDeliveryRequest }
  | { kind: typeof FAILURE; body: ReportDeliveryFailureRequest };

/** Guarda en el teléfono lo que el repartidor ya hizo; se envía solo, con o sin señal ahora. */
export function useRecordFact(deliveryId: string) {
  const { outbox } = useAppServices();
  const queryClient = useQueryClient();
  return useMutation({
    networkMode: "always",
    mutationFn: async ({ kind, body }: DeliveryFact) => {
      await outbox.enqueue(kind, deliveryId, body ?? null);
      if (kind !== PICKUP) setClosing(queryClient, true);
    },
  });
}
